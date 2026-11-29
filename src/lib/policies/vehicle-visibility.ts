/**
 * Visibilidade de dados de veículos por perfil (RBAC por dado).
 *
 * Função pura: recebe o papel do membro (GarageRole) e um veículo já carregado
 * (com os campos calculados pelo VehicleService) e devolve apenas a visão
 * permitida àquele papel. Devolve `null` quando o papel não pode ver o veículo
 * em absoluto (o chamador deve tratar como "não encontrado").
 *
 * Regras:
 *
 * MECANICO
 *   - Vê apenas veículos em PREPARACAO (lista e detalhe).
 *   - Remove: acquisitionPrice, campos fipe*, breakdown, totalAccumulatedCost,
 *     totalOtherCost, expensesByCategory, targetSalePrice, minimumSalePrice,
 *     supplier/supplierId e o objeto `sale` inteiro (com cliente e vendedor).
 *   - Gastos (expenses): mantém apenas id, veículo, categoria, descrição,
 *     partsCost, laborCost, data e criação. Valor total, fornecedor, status de
 *     pagamento, comprovante, notas e autor são removidos.
 *   - Mantém totalPartsCost e totalLaborCost (partes e serviços).
 *
 * VENDEDOR
 *   - Vê veículos em PREPARACAO, A_VENDA e VENDIDO.
 *   - Remove: acquisitionPrice, fipePriceAtAcquisition, fipeDiscountPercentage,
 *     breakdown, totalAccumulatedCost, totalOtherCost, expensesByCategory,
 *     supplier/supplierId.
 *   - Mantém preço alvo e preço mínimo, fipeCode e fipeReferenceMonth.
 *   - Gastos (expenses): mesma lista restrita do MECANICO.
 *   - Venda (sale): mantém status da venda (finalSalePrice, paymentMethod,
 *     saleDate, valores de pagamento, tradeInValue, sellerUser). Remove
 *     totalAccumulatedCost, grossProfit, netProfit, salesCommissionAmount,
 *     taxAmount e otherDeductions.
 *   - Cliente: mantém nome, contato e cidade/UF; remove endereço e mascara
 *     CPF/CNPJ.
 *   - Veículo de troca (tradeInVehicle): aplica esta mesma regra.
 *
 * VIEWER
 *   - Visão completa (comportamento atual), exceto CPF/CNPJ do cliente, que é
 *     mascarado (ex.: CPF 123.456.789-01 vira ***.456.789-**).
 *
 * GERENTE, ADMIN, OWNER
 *   - Visão completa, sem mascaramento.
 *
 * Qualquer papel não listado acima é negado (fail closed).
 */
import type { GarageRole, VehicleStatus } from "@prisma/client";

/** Veículo já carregado e enriquecido pelo VehicleService, com a forma mínima usada aqui. */
export interface VehicleVisibilityInput {
  status: VehicleStatus;
  expenses?: ReadonlyArray<Record<string, unknown>>;
  sale?: Record<string, unknown> | null;
  [campo: string]: unknown;
}

/** Veículo já filtrado para o papel do solicitante. */
export type VisibleVehicle = Record<string, unknown>;

type PapelComCampoRestrito = Extract<GarageRole, "MECANICO" | "VENDEDOR" | "VIEWER">;

const CAMPOS_FIPE_E_CUSTO_MECANICO = [
  "acquisitionPrice",
  "fipeCode",
  "fipePriceAtAcquisition",
  "fipeReferenceMonth",
  "fipeDiscountPercentage",
  "breakdown",
  "totalAccumulatedCost",
  "totalOtherCost",
  "expensesByCategory",
  "targetSalePrice",
  "minimumSalePrice",
  "supplier",
  "supplierId",
  "sale",
] as const;

const CAMPOS_CUSTO_INTERNO_VENDEDOR = [
  "acquisitionPrice",
  "fipePriceAtAcquisition",
  "fipeDiscountPercentage",
  "breakdown",
  "totalAccumulatedCost",
  "totalOtherCost",
  "expensesByCategory",
  "supplier",
  "supplierId",
] as const;

const CAMPOS_GASTO_PERMITIDOS_RESTRITO = [
  "id",
  "vehicleId",
  "category",
  "description",
  "partsCost",
  "laborCost",
  "expenseDate",
  "createdAt",
] as const;

const CAMPOS_VENDA_REMOVIDOS_VENDEDOR = [
  "totalAccumulatedCost",
  "grossProfit",
  "netProfit",
  "salesCommissionAmount",
  "taxAmount",
  "otherDeductions",
] as const;

/**
 * Status de veículo que o papel pode listar/consultar.
 * `null` significa sem restrição de status.
 */
export function visibleVehicleStatuses(role: GarageRole): VehicleStatus[] | null {
  switch (role) {
    case "MECANICO":
      return ["PREPARACAO"];
    case "VENDEDOR":
    case "VIEWER":
    case "GERENTE":
    case "ADMIN":
    case "OWNER":
      return null;
    default:
      return [];
  }
}

/** Indica se o papel pode ver um veículo com determinado status. */
export function canViewVehicleStatus(role: GarageRole, status: VehicleStatus): boolean {
  const permitidos = visibleVehicleStatuses(role);
  return permitidos === null || permitidos.includes(status);
}

/**
 * Mascara CPF (11 dígitos) ou CNPJ (14 dígitos).
 * Ex.: "12345678901" -> "***.456.789-**"; "12345678000190" -> "**.345.678/****-**".
 * Valores com outro tamanho viram "***".
 */
export function maskDocument(valor: unknown): string {
  if (typeof valor !== "string") return "***";
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 11) {
    return `***.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-**`;
  }
  if (digitos.length === 14) {
    return `**.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/****-**`;
  }
  return "***";
}

function copiarSemCampos(
  origem: Record<string, unknown>,
  campos: ReadonlyArray<string>
): Record<string, unknown> {
  const copia: Record<string, unknown> = { ...origem };
  for (const campo of campos) {
    delete copia[campo];
  }
  return copia;
}

function selecionarCampos(
  origem: Record<string, unknown>,
  campos: ReadonlyArray<string>
): Record<string, unknown> {
  const resultado: Record<string, unknown> = {};
  for (const campo of campos) {
    if (campo in origem) resultado[campo] = origem[campo];
  }
  return resultado;
}

function visaoGastosRestrita(
  gastos: ReadonlyArray<Record<string, unknown>>
): Record<string, unknown>[] {
  return gastos.map((gasto) => selecionarCampos(gasto, CAMPOS_GASTO_PERMITIDOS_RESTRITO));
}

function visaoCliente(cliente: unknown, mascararDocumento: boolean): unknown {
  if (!cliente || typeof cliente !== "object") return cliente;
  const dados = cliente as Record<string, unknown>;
  const copia: Record<string, unknown> = { ...dados };
  if (mascararDocumento) {
    copia.documentCpfCnpj = maskDocument(dados.documentCpfCnpj);
  }
  return copia;
}

function visaoVenda(
  papel: PapelComCampoRestrito,
  venda: Record<string, unknown>
): Record<string, unknown> {
  if (papel === "VENDEDOR") {
    const semCustoInterno = copiarSemCampos(venda, CAMPOS_VENDA_REMOVIDOS_VENDEDOR);
    if (semCustoInterno.customer && typeof semCustoInterno.customer === "object") {
      const cliente = copiarSemCampos(
        visaoCliente(semCustoInterno.customer, true) as Record<string, unknown>,
        ["address"]
      );
      semCustoInterno.customer = cliente;
    }
    if (semCustoInterno.tradeInVehicle && typeof semCustoInterno.tradeInVehicle === "object") {
      const trocaFiltrada = applyVehicleVisibility(
        "VENDEDOR",
        semCustoInterno.tradeInVehicle as VehicleVisibilityInput
      );
      if (trocaFiltrada) {
        semCustoInterno.tradeInVehicle = trocaFiltrada;
      } else {
        delete semCustoInterno.tradeInVehicle;
      }
    }
    return semCustoInterno;
  }

  // VIEWER: visão completa, exceto CPF/CNPJ do cliente mascarado.
  const copia: Record<string, unknown> = { ...venda };
  if (copia.customer) {
    copia.customer = visaoCliente(copia.customer, true);
  }
  return copia;
}

/**
 * Aplica a visão permitida ao papel sobre um veículo já carregado.
 * Devolve `null` quando o papel não pode ver o veículo.
 */
export function applyVehicleVisibility(
  role: GarageRole,
  vehicle: VehicleVisibilityInput
): VisibleVehicle | null {
  if (!canViewVehicleStatus(role, vehicle.status)) return null;

  switch (role) {
    case "MECANICO": {
      const visao = copiarSemCampos(vehicle, CAMPOS_FIPE_E_CUSTO_MECANICO);
      if (Array.isArray(vehicle.expenses)) {
        visao.expenses = visaoGastosRestrita(vehicle.expenses);
      }
      return visao;
    }

    case "VENDEDOR": {
      const visao = copiarSemCampos(vehicle, CAMPOS_CUSTO_INTERNO_VENDEDOR);
      if (Array.isArray(vehicle.expenses)) {
        visao.expenses = visaoGastosRestrita(vehicle.expenses);
      }
      if (vehicle.sale) {
        visao.sale = visaoVenda("VENDEDOR", vehicle.sale);
      }
      return visao;
    }

    case "VIEWER": {
      const visao: Record<string, unknown> = { ...vehicle };
      if (vehicle.sale) {
        visao.sale = visaoVenda("VIEWER", vehicle.sale);
      }
      return visao;
    }

    case "GERENTE":
    case "ADMIN":
    case "OWNER":
      return { ...vehicle };

    default:
      return null;
  }
}
