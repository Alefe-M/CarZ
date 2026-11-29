import prisma from "../prisma";
import { CreateSaleTransactionInput } from "../validations/sale.schema";
import { calculateDirectCost, calculateProfitAndMargins } from "../calculations";
import { Prisma, VehicleAcquisitionType, VehicleStatus } from "@prisma/client";
import Decimal from "decimal.js";
import { recordAudit } from "../audit";

/**
 * Erro de regra de negócio com mensagem segura para exibir ao usuário.
 * `status` é o código HTTP sugerido (400 para validação, 409 para conflito).
 */
export class SaleDomainError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "SaleDomainError";
    this.status = status;
  }
}

/**
 * Traduz erros do Prisma conhecidos para erros de domínio.
 * Qualquer outro erro é devolvido intacto (a rota responde 500 genérico).
 */
function mapSaleDatabaseError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const rawTarget = error.meta?.target;
      const target = Array.isArray(rawTarget) ? rawTarget.map(String) : [String(rawTarget ?? "")];

      if (target.some((field) => field.includes("vehicleId"))) {
        return new SaleDomainError("Este veículo já possui uma venda registrada.", 409);
      }
      if (target.some((field) => field.includes("plate"))) {
        return new SaleDomainError("A placa do veículo de troca já está cadastrada nesta garagem.", 409);
      }
      if (target.some((field) => field.includes("vin"))) {
        return new SaleDomainError("O VIN do veículo de troca já está cadastrado nesta garagem.", 409);
      }
    }
    if (error.code === "P2025") {
      return new SaleDomainError(
        "Os dados do veículo mudaram durante a operação. Atualize a página e tente novamente.",
        409
      );
    }
  }
  return error;
}

export class SaleService {
  /**
   * 1. Registra a venda de um veículo, liquida a negociação e processa Trade-in
   */
  static async createSale(
    garageId: string,
    sellerUserId: string,
    input: CreateSaleTransactionInput
  ) {
    try {
      // Qualquer erro dentro da transação (inclusive os mapeados) provoca rollback completo.
      return await prisma.$transaction(async (tx) => {
        // 1. Busca o veículo e seus gastos acumulados
        const vehicle = await tx.vehicle.findFirst({
          where: { id: input.vehicleId, garageId },
          include: { expenses: true },
        });

        if (!vehicle) {
          throw new SaleDomainError("Veículo não encontrado nesta garagem.", 404);
        }

        if (vehicle.status === VehicleStatus.VENDIDO) {
          throw new SaleDomainError("Este veículo já foi vendido anteriormente.", 409);
        }
        if (vehicle.status !== VehicleStatus.A_VENDA) {
          throw new SaleDomainError("A venda só pode ser concluída para veículos disponíveis à venda.");
        }

        const customer = await tx.customer.findFirst({
          where: { id: input.customerId, garageId },
          select: { id: true },
        });
        if (!customer) {
          throw new SaleDomainError("Cliente não encontrado nesta garagem.", 404);
        }

        // 2. Calcula o custo direto acumulado total até o fechamento da venda
        const totalAccumulatedCost = calculateDirectCost(
          vehicle.acquisitionPrice,
          vehicle.expenses
        );

        // 3. Calcula lucratividade líquida e bruta
        const tradeInValue = input.tradeInVehicle?.agreedTradeValue || 0;
        const profitMetrics = calculateProfitAndMargins(
          input.finalSalePrice,
          totalAccumulatedCost,
          input.salesCommissionAmount,
          input.taxAmount,
          input.otherDeductions
        );

        // 4. Cria a transação de venda com congelamento histórico dos valores
        const sale = await tx.saleTransaction.create({
          data: {
            garageId,
            vehicleId: vehicle.id,
            customerId: input.customerId,
            sellerUserId,
            saleDate: new Date(input.saleDate),
            finalSalePrice: new Decimal(input.finalSalePrice),
            paymentMethod: input.paymentMethod,
            cashAmount: new Decimal(input.cashAmount),
            financedAmount: new Decimal(input.financedAmount),
            salesCommissionAmount: new Decimal(input.salesCommissionAmount),
            taxAmount: new Decimal(input.taxAmount),
            otherDeductions: new Decimal(input.otherDeductions),
            tradeInValue: new Decimal(tradeInValue),
            totalAccumulatedCost: new Decimal(totalAccumulatedCost),
            grossProfit: new Decimal(profitMetrics.grossProfit),
            netProfit: new Decimal(profitMetrics.netProfit),
            notes: input.notes,
          },
        });

        await recordAudit(tx, {
          garageId,
          userId: sellerUserId,
          action: "CREATE",
          entity: "sale",
          entityId: sale.id,
          after: { vehicleId: vehicle.id, finalSalePrice: input.finalSalePrice, paymentMethod: input.paymentMethod, tradeInValue: tradeInValue },
        });

        // 5. Altera o status do veículo vendido para 3ª Etapa: VENDIDO
        await tx.vehicle.update({
          where: { id: vehicle.id },
          data: {
            status: VehicleStatus.VENDIDO,
          },
        });
        await recordAudit(tx, {
          garageId,
          userId: sellerUserId,
          action: "UPDATE_STATUS",
          entity: "vehicle",
          entityId: vehicle.id,
          before: { status: vehicle.status },
          after: { status: VehicleStatus.VENDIDO, motivo: "venda", saleId: sale.id },
        });

        // 6. REGRA ESPECIAL DE TRADE-IN (Carro na Troca):
        // Se um veículo entrou como parte de pagamento, cadastra-o automaticamente no estoque em [PREPARACAO]
        if (input.tradeInVehicle && tradeInValue > 0) {
          const tradeIn = input.tradeInVehicle;

          await tx.vehicle.create({
            data: {
              garageId,
              plate: tradeIn.plate,
              // Sem chassi/RENAVAM informados, os campos ficam nulos (nunca valores fictícios).
              vin: tradeIn.vin || null,
              renavam: tradeIn.renavam || null,
              brand: tradeIn.brand,
              model: tradeIn.model,
              version: tradeIn.notes || undefined,
              yearManufacture: tradeIn.yearManufacture || tradeIn.yearModel,
              yearModel: tradeIn.yearModel,
              color: tradeIn.color || "Prata",
              mileageIn: tradeIn.mileageIn || 0,
              mileageCurrent: tradeIn.mileageIn || 0,
              status: VehicleStatus.PREPARACAO, // Novo carro entra direto na 1ª Etapa
              acquisitionType: VehicleAcquisitionType.TROCA_TRADE_IN,
              acquisitionDate: new Date(input.saleDate),
              acquisitionPrice: new Decimal(tradeIn.agreedTradeValue),
              tradeInFromSaleId: sale.id, // Vínculo com a venda de origem
              notes: `Veículo recebido na troca na venda do ${vehicle.brand} ${vehicle.model} (${vehicle.plate}). ${tradeIn.notes || ""}`.trim(),
            },
          });
        }

        return sale;
      });
    } catch (error) {
      throw mapSaleDatabaseError(error);
    }
  }

  /**
   * 2. Lista o histórico de vendas realizadas na garagem
   */
  static async listSales(garageId: string) {
    return prisma.saleTransaction.findMany({
      where: { garageId },
      include: {
        vehicle: true,
        customer: true,
        sellerUser: { select: { id: true, name: true } },
        tradeInVehicle: true,
      },
      orderBy: { saleDate: "desc" },
    });
  }
}
