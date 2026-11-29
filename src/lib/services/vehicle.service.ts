import prisma from "../prisma";
import { CreateVehicleInput } from "../validations/vehicle.schema";
import { Prisma, VehicleStatus } from "@prisma/client";
import {
  calculateDirectCost,
  calculateVehicleCostBreakdown,
  calculateFipeDiscount,
} from "../calculations";
import Decimal from "decimal.js";
import { assertVehicleStatusTransition } from "../vehicle-lifecycle";
import { recordAudit } from "../audit";

export const DUPLICATE_VEHICLE_MESSAGE =
  "Já existe um veículo cadastrado com esta Placa ou Chassi nesta garagem.";

/** Erro de regra de negócio: já existe veículo com a mesma placa ou chassi na garagem (HTTP 409). */
export class VehicleConflictError extends Error {
  constructor(message: string = DUPLICATE_VEHICLE_MESSAGE) {
    super(message);
    this.name = "VehicleConflictError";
  }
}

export class VehicleService {
  /**
   * 1. Lista veículos da garagem com filtros e contagem por etapa.
   * `allowedStatuses` restringe a consulta no banco aos status visíveis ao papel.
   */
  static async listVehicles(
    garageId: string,
    filters?: {
      status?: VehicleStatus;
      search?: string;
    },
    allowedStatuses?: VehicleStatus[] | null
  ) {
    const where: any = { garageId };

    if (filters?.status) {
      where.status = filters.status;
    }

    if (allowedStatuses) {
      if (where.status && !allowedStatuses.includes(where.status)) {
        return [];
      }
      where.status = where.status ?? { in: allowedStatuses };
    }

    if (filters?.search) {
      const search = filters.search.trim();
      where.OR = [
        { plate: { contains: search, mode: "insensitive" } },
        { model: { contains: search, mode: "insensitive" } },
        { brand: { contains: search, mode: "insensitive" } },
        { vin: { contains: search, mode: "insensitive" } },
      ];
    }

    const vehicles = await prisma.vehicle.findMany({
      where,
      include: {
        expenses: true,
        sale: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return vehicles.map((vehicle) => {
      const breakdown = calculateVehicleCostBreakdown(
        vehicle.acquisitionPrice,
        vehicle.expenses
      );

      const fipeDiscount = vehicle.fipePriceAtAcquisition
        ? calculateFipeDiscount(vehicle.acquisitionPrice, vehicle.fipePriceAtAcquisition)
        : null;

      return {
        ...vehicle,
        breakdown,
        totalAccumulatedCost: breakdown.totalAccumulatedCost,
        totalPartsCost: breakdown.totalPartsCost,
        totalLaborCost: breakdown.totalLaborCost,
        fipeDiscountPercentage: fipeDiscount,
        expenseCount: vehicle.expenses.length,
      };
    });
  }

  /**
   * 2. Obtém a ficha técnica completa e dossiê financeiro do veículo com detalhamento de peças e serviços
   */
  static async getVehicleById(garageId: string, vehicleId: string) {
    const vehicle = await prisma.vehicle.findFirst({
      where: {
        id: vehicleId,
        garageId,
      },
      include: {
        expenses: {
          include: {
            createdByUser: { select: { id: true, name: true } },
            supplier: true,
          },
          orderBy: { expenseDate: "desc" },
        },
        sale: {
          include: {
            customer: true,
            sellerUser: { select: { id: true, name: true } },
            tradeInVehicle: true,
          },
        },
        supplier: true,
      },
    });

    if (!vehicle) {
      throw new Error("Veículo não encontrado nesta garagem.");
    }

    const breakdown = calculateVehicleCostBreakdown(
      vehicle.acquisitionPrice,
      vehicle.expenses
    );

    const fipeDiscount = vehicle.fipePriceAtAcquisition
      ? calculateFipeDiscount(vehicle.acquisitionPrice, vehicle.fipePriceAtAcquisition)
      : null;

    // Resumo de despesas agrupado por categoria
    const expensesByCategory = vehicle.expenses.reduce((acc, exp) => {
      const cat = exp.category;
      acc[cat] = (acc[cat] || 0) + new Decimal(exp.amount).toNumber();
      return acc;
    }, {} as Record<string, number>);

    return {
      ...vehicle,
      breakdown,
      totalAccumulatedCost: breakdown.totalAccumulatedCost,
      totalPartsCost: breakdown.totalPartsCost,
      totalLaborCost: breakdown.totalLaborCost,
      totalOtherCost: breakdown.totalOtherCost,
      fipeDiscountPercentage: fipeDiscount,
      expensesByCategory,
    };
  }

  /**
   * 3. Cadastra nova entrada de veículo (inicia na etapa PREPARACAO)
   */
  static async createVehicle(garageId: string, input: CreateVehicleInput, userId: string) {
    // Chassi é opcional: só entra na verificação de duplicidade quando informado.
    // Um filtro { vin: undefined } no OR casaria com qualquer veículo da garagem.
    const condicoes: Prisma.VehicleWhereInput[] = [{ plate: input.plate }];
    if (input.vin) condicoes.push({ vin: input.vin });

    const existing = await prisma.vehicle.findFirst({
      where: { garageId, OR: condicoes },
    });

    if (existing) {
      throw new VehicleConflictError();
    }

    try {
      return await prisma.$transaction(async (tx) => {
      const created = await tx.vehicle.create({
        data: {
          garageId,
          plate: input.plate,
          vin: input.vin,
          renavam: input.renavam,
          brand: input.brand,
          model: input.model,
          version: input.version,
          yearManufacture: input.yearManufacture,
          yearModel: input.yearModel,
          color: input.color,
          fuelType: input.fuelType,
          transmission: input.transmission,
          mileageIn: input.mileageIn,
          mileageCurrent: input.mileageIn,
          status: VehicleStatus.PREPARACAO,
          acquisitionType: input.acquisitionType,
          acquisitionDate: new Date(input.acquisitionDate),
          acquisitionPrice: new Decimal(input.acquisitionPrice),
          fipeCode: input.fipeCode,
          fipePriceAtAcquisition: input.fipePriceAtAcquisition
            ? new Decimal(input.fipePriceAtAcquisition)
            : null,
          fipeReferenceMonth: input.fipeReferenceMonth,
          targetSalePrice: input.targetSalePrice
            ? new Decimal(input.targetSalePrice)
            : null,
          minimumSalePrice: input.minimumSalePrice
            ? new Decimal(input.minimumSalePrice)
            : null,
          supplierId: input.supplierId,
          notes: input.notes,
        },
      });
      await recordAudit(tx, {
        garageId,
        userId,
        action: "CREATE",
        entity: "vehicle",
        entityId: created.id,
        after: { plate: created.plate, brand: created.brand, model: created.model, status: created.status },
      });
      return created;
      });
    } catch (error) {
      // Corrida entre a verificação prévia e o INSERT: violação de unicidade (garageId+plate / garageId+vin).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new VehicleConflictError();
      }
      throw error;
    }
  }

  /**
   * 4. Altera a etapa do veículo (PREPARACAO -> A_VENDA -> VENDIDO)
   */
  static async updateVehicleStatus(
    garageId: string,
    vehicleId: string,
    newStatus: VehicleStatus,
    notes: string | undefined,
    userId: string
  ) {
    return prisma.$transaction(async (tx) => {
      // Leitura dentro da transação para não validar transição sobre estado já alterado.
      const vehicle = await tx.vehicle.findFirst({
        where: { id: vehicleId, garageId },
      });

      if (!vehicle) {
        throw new Error("Veículo não encontrado.");
      }

      assertVehicleStatusTransition(vehicle.status, newStatus);

      const updated = await tx.vehicle.update({
        where: { id: vehicleId },
        data: {
          status: newStatus,
          notes: notes ? `${vehicle.notes || ""}\n[Status -> ${newStatus}]: ${notes}` : vehicle.notes,
        },
      });

      await recordAudit(tx, {
        garageId,
        userId,
        action: "UPDATE_STATUS",
        entity: "vehicle",
        entityId: vehicleId,
        before: { status: vehicle.status },
        after: { status: newStatus, notes: notes ?? null },
      });

      return updated;
    });
  }
}
