import { CreateSaleTransactionSchema } from "./sale.schema";

function assertEqual(actual: any, expected: any, message: string) {
  if (actual !== expected) {
    console.error(`❌ FALHOU: ${message}. Esperado: ${expected}, Recebido: ${actual}`);
    process.exit(1);
  } else {
    console.log(`✅ PASSOU: ${message}`);
  }
}

function assertTrue(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FALHOU: ${message}`);
    process.exit(1);
  } else {
    console.log(`✅ PASSOU: ${message}`);
  }
}

const base = {
  vehicleId: "123e4567-e89b-12d3-a456-426614174000",
  customerId: "123e4567-e89b-12d3-a456-426614174001",
  saleDate: "2026-11-29",
  paymentMethod: "MISTO",
};

const tradeIn = {
  plate: "ABC1D23",
  brand: "Fiat",
  model: "Uno",
  yearModel: 2015,
  agreedTradeValue: 20000,
};

console.log("\n==========================================");
console.log("TESTES DA CONCILIAÇÃO DE PAGAMENTO (sale.schema)");
console.log("==========================================\n");

// 1. Soma correta com troca passa
const withTrade = CreateSaleTransactionSchema.safeParse({
  ...base,
  finalSalePrice: 100000,
  cashAmount: 80000,
  tradeInVehicle: tradeIn,
});
assertEqual(withTrade.success, true, "soma correta (dinheiro + troca = preço) passa");

// 2. Soma correta com financiamento passa
const withFinancing = CreateSaleTransactionSchema.safeParse({
  ...base,
  paymentMethod: "FINANCIAMENTO",
  finalSalePrice: 100000,
  cashAmount: 30000,
  financedAmount: 70000,
});
assertEqual(withFinancing.success, true, "soma correta (dinheiro + financiamento = preço) passa");

// 3. Soma divergente falha
const divergent = CreateSaleTransactionSchema.safeParse({
  ...base,
  finalSalePrice: 100000,
  cashAmount: 80000,
  tradeInVehicle: { ...tradeIn, agreedTradeValue: 15000 },
});
assertEqual(divergent.success, false, "soma divergente (80000 + 15000 != 100000) falha");
if (!divergent.success) {
  const message = divergent.error.issues[0]?.message ?? "";
  assertTrue(message.includes("R$ 95000,00") && message.includes("R$ 100000,00"), "mensagem de divergência informa o total pago e o preço final");
}

// 4. Precisão decimal: 0,1 + 0,2 deve bater com 0,3 (aritmética de ponto flutuante falharia)
const decimalPrecision = CreateSaleTransactionSchema.safeParse({
  ...base,
  finalSalePrice: 0.3,
  cashAmount: 0.1,
  financedAmount: 0.2,
});
assertEqual(decimalPrecision.success, true, "precisão decimal: 0,1 + 0,2 = 0,3 passa");

// 5. Troca sem VIN e RENAVAM continua válida (regressão do commit anterior)
const tradeWithoutDocs = CreateSaleTransactionSchema.safeParse({
  ...base,
  finalSalePrice: 50000,
  cashAmount: 30000,
  tradeInVehicle: { ...tradeIn, agreedTradeValue: 20000 },
});
assertEqual(tradeWithoutDocs.success, true, "troca sem VIN/RENAVAM passa na validação");

console.log("\n✅ TODOS OS TESTES DE SCHEMA PASSARAM\n");
