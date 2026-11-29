import {
  applyVehicleVisibility,
  canViewVehicleStatus,
  maskDocument,
  visibleVehicleStatuses,
  VehicleVisibilityInput,
} from "./vehicle-visibility";

function assertEqual(actual: any, expected: any, message: string) {
  if (actual !== expected) {
    console.error(`❌ FALHOU: ${message}. Esperado: ${expected}, Recebido: ${actual}`);
    process.exit(1);
  } else {
    console.log(`✅ PASSOU: ${message}`);
  }
}

function assertTrue(condition: boolean, message: string) {
  assertEqual(condition, true, message);
}

console.log("\n==========================================");
console.log("TESTES DE VISIBILIDADE DE VEÍCULOS (CarZ)");
console.log("==========================================\n");

function criarVeiculo(status: "PREPARACAO" | "A_VENDA" | "VENDIDO"): VehicleVisibilityInput {
  return {
    id: "veh-1",
    status,
    plate: "ABC1D23",
    acquisitionPrice: 95000,
    fipeCode: "001234-5",
    fipePriceAtAcquisition: 100000,
    fipeDiscountPercentage: 5,
    targetSalePrice: 120000,
    minimumSalePrice: 110000,
    breakdown: { acquisitionPrice: 95000, totalPartsCost: 500 },
    totalAccumulatedCost: 96000,
    totalPartsCost: 500,
    totalLaborCost: 800,
    totalOtherCost: 200,
    expensesByCategory: { MANUTENCAO_MECANICA: 1300 },
    supplier: { id: "sup-1", tradeName: "Fornecedor" },
    supplierId: "sup-1",
    expenses: [
      {
        id: "exp-1",
        vehicleId: "veh-1",
        category: "MANUTENCAO_MECANICA",
        description: "Troca de pastilhas",
        partsCost: 20,
        laborCost: 50,
        amount: 70,
        paymentStatus: "PAGO",
        supplier: { tradeName: "Oficina" },
        receiptFileUrl: "https://example.test/nf.pdf",
        expenseDate: new Date("2026-01-10"),
        createdAt: new Date("2026-01-10"),
      },
    ],
    sale: {
      id: "sale-1",
      finalSalePrice: 118000,
      paymentMethod: "A_VISTA_PIX",
      saleDate: new Date("2026-02-01"),
      netProfit: 15000,
      grossProfit: 17000,
      totalAccumulatedCost: 96000,
      salesCommissionAmount: 1000,
      taxAmount: 500,
      otherDeductions: 0,
      customer: {
        id: "cli-1",
        name: "Maria Silva",
        documentCpfCnpj: "12345678901",
        phone: "11999990000",
        email: "maria@example.test",
        address: "Rua Exemplo, 1",
        city: "São Paulo",
        state: "SP",
      },
      sellerUser: { id: "usr-1", name: "Vendedor" },
    },
  };
}

// 1. MECANICO não vê veículo fora de PREPARACAO
assertEqual(
  JSON.stringify(visibleVehicleStatuses("MECANICO")),
  JSON.stringify(["PREPARACAO"]),
  "MECANICO tem apenas PREPARACAO como status visível"
);
assertEqual(canViewVehicleStatus("MECANICO", "A_VENDA"), false, "MECANICO não pode ver veículo A_VENDA");
assertEqual(canViewVehicleStatus("MECANICO", "VENDIDO"), false, "MECANICO não pode ver veículo VENDIDO");
assertEqual(
  applyVehicleVisibility("MECANICO", criarVeiculo("A_VENDA")),
  null,
  "MECANICO não recebe veículo fora de PREPARACAO (null)"
);
assertTrue(
  applyVehicleVisibility("MECANICO", criarVeiculo("PREPARACAO")) !== null,
  "MECANICO recebe veículo em PREPARACAO"
);

// 2. MECANICO não recebe campo `sale` nem acquisitionPrice
const visaoMecanico = applyVehicleVisibility("MECANICO", criarVeiculo("PREPARACAO")) as Record<string, unknown>;
assertEqual("sale" in visaoMecanico, false, "MECANICO não recebe o campo sale");
assertEqual("acquisitionPrice" in visaoMecanico, false, "MECANICO não recebe acquisitionPrice");
assertEqual("breakdown" in visaoMecanico, false, "MECANICO não recebe breakdown");
assertEqual("targetSalePrice" in visaoMecanico, false, "MECANICO não recebe preço alvo");
assertEqual("fipeCode" in visaoMecanico, false, "MECANICO não recebe dados FIPE");
const gastoMecanico = (visaoMecanico.expenses as Record<string, unknown>[])[0];
assertEqual(gastoMecanico.partsCost, 20, "MECANICO vê partsCost do gasto");
assertEqual(gastoMecanico.laborCost, 50, "MECANICO vê laborCost do gasto");
assertEqual(gastoMecanico.description, "Troca de pastilhas", "MECANICO vê descrição do gasto");
assertEqual("amount" in gastoMecanico, false, "MECANICO não vê valor total do gasto");
assertEqual("supplier" in gastoMecanico, false, "MECANICO não vê fornecedor do gasto");
assertEqual(visaoMecanico.totalPartsCost, 500, "MECANICO vê totalPartsCost");

// 3. VIEWER recebe CPF mascarado
assertEqual(maskDocument("12345678901"), "***.456.789-**", "CPF é mascarado no formato ***.456.789-**");
assertEqual(maskDocument("12345678000190"), "**.345.678/****-**", "CNPJ é mascarado");
const visaoViewer = applyVehicleVisibility("VIEWER", criarVeiculo("VENDIDO")) as Record<string, any>;
assertEqual(visaoViewer.sale.customer.documentCpfCnpj, "***.456.789-**", "VIEWER recebe CPF do cliente mascarado");
assertEqual(visaoViewer.acquisitionPrice, 95000, "VIEWER mantém visão completa (acquisitionPrice)");
assertEqual(visaoViewer.sale.netProfit, 15000, "VIEWER mantém lucro líquido da venda");

// Complementares: GERENTE sem máscara; VENDEDOR sem custo interno e com CPF mascarado
const visaoGerente = applyVehicleVisibility("GERENTE", criarVeiculo("VENDIDO")) as Record<string, any>;
assertEqual(visaoGerente.sale.customer.documentCpfCnpj, "12345678901", "GERENTE recebe CPF completo");

const visaoVendedor = applyVehicleVisibility("VENDEDOR", criarVeiculo("A_VENDA")) as Record<string, any>;
assertEqual("acquisitionPrice" in visaoVendedor, false, "VENDEDOR não recebe acquisitionPrice");
assertEqual("breakdown" in visaoVendedor, false, "VENDEDOR não recebe breakdown");
assertEqual(visaoVendedor.targetSalePrice, 120000, "VENDEDOR vê preço alvo");
assertEqual(visaoVendedor.sale.finalSalePrice, 118000, "VENDEDOR vê preço final da venda");
assertEqual("netProfit" in visaoVendedor.sale, false, "VENDEDOR não recebe lucro líquido");
assertEqual(visaoVendedor.sale.customer.name, "Maria Silva", "VENDEDOR vê nome do cliente");
assertEqual(visaoVendedor.sale.customer.documentCpfCnpj, "***.456.789-**", "VENDEDOR recebe CPF mascarado");

// Papel desconhecido é negado (fail closed)
assertEqual(
  applyVehicleVisibility("INEXISTENTE" as any, criarVeiculo("PREPARACAO")),
  null,
  "Papel desconhecido não recebe veículo"
);

console.log("\n🎉 Todos os testes de visibilidade passaram!\n");
