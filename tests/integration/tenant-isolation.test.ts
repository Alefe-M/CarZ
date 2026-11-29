/**
 * Teste de integração (PostgreSQL real): isolamento entre garagens e trilha de auditoria.
 *
 * Requer DATABASE_URL apontando para um banco já migrado (`prisma migrate deploy`).
 * Cria dados com sufixo aleatório e remove as garagens criadas ao final.
 *
 * Execução: npx tsx tests/integration/tenant-isolation.test.ts
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient, VehicleAcquisitionType, VehicleStatus } from "@prisma/client";
import { VehicleService } from "../../src/lib/services/vehicle.service";
import { ExpenseService } from "../../src/lib/services/expense.service";

const prisma = new PrismaClient();
const sufixo = crypto.randomBytes(4).toString("hex");
const criadosGarageIds: string[] = [];
let passou = 0;

async function caso(nome: string, fn: () => Promise<void>) {
  try {
    await fn();
    passou++;
    console.log(`✅ PASSOU: ${nome}`);
  } catch (error) {
    console.error(`❌ FALHOU: ${nome}`);
    throw error;
  }
}

async function main() {
  console.log("\nTESTES DE INTEGRAÇÃO: ISOLAMENTO DE GARAGENS E AUDITORIA\n");

  const usuario = await prisma.user.create({
    data: {
      name: "Teste Integração",
      email: `integracao-${sufixo}@teste.local`,
      passwordHash: "nao-usado",
    },
  });

  const garagemA = await prisma.garage.create({
    data: { name: "Garagem A", slug: `int-a-${sufixo}` },
  });
  const garagemB = await prisma.garage.create({
    data: { name: "Garagem B", slug: `int-b-${sufixo}` },
  });
  criadosGarageIds.push(garagemA.id, garagemB.id);

  await prisma.garageMember.createMany({
    data: [
      { garageId: garagemA.id, userId: usuario.id, role: "OWNER" },
      { garageId: garagemB.id, userId: usuario.id, role: "OWNER" },
    ],
  });

  const veiculoA = await prisma.vehicle.create({
    data: {
      garageId: garagemA.id,
      plate: `IA${sufixo.slice(0, 5).toUpperCase()}`.slice(0, 7),
      vin: `VINA${sufixo}${sufixo}`.slice(0, 17),
      renavam: "12345678901",
      brand: "Fiat",
      model: "Uno",
      yearManufacture: 2015,
      yearModel: 2015,
      color: "Branca",
      mileageIn: 10000,
      mileageCurrent: 10000,
      status: VehicleStatus.PREPARACAO,
      acquisitionType: VehicleAcquisitionType.COMPRA_DIRETA_PF,
      acquisitionDate: new Date("2026-01-10"),
      acquisitionPrice: 30000,
    },
  });

  await caso("veículo de outra garagem não pode ser consultado", async () => {
    await assert.rejects(
      () => VehicleService.getVehicleById(garagemB.id, veiculoA.id),
      /não encontrado/i
    );
  });

  await caso("gasto não pode ser lançado em veículo de outra garagem", async () => {
    await assert.rejects(
      () =>
        ExpenseService.createVehicleExpense(garagemB.id, usuario.id, {
          vehicleId: veiculoA.id,
          category: "MANUTENCAO_MECANICA",
          description: "Troca de pastilhas",
          partsCost: 20,
          laborCost: 50,
          amount: 70,
          expenseDate: "2026-02-01",
          paymentStatus: "PAGO",
        } as any),
      /não encontrado/i
    );
    const gastos = await prisma.vehicleExpense.count({ where: { vehicleId: veiculoA.id } });
    assert.equal(gastos, 0, "nenhum gasto deve ter sido gravado");
  });

  await caso("consulta da própria garagem funciona", async () => {
    const veiculo = await VehicleService.getVehicleById(garagemA.id, veiculoA.id);
    assert.equal(veiculo.id, veiculoA.id);
  });

  await caso("alteração de status gera registro de auditoria com estado anterior", async () => {
    await VehicleService.updateVehicleStatus(garagemA.id, veiculoA.id, VehicleStatus.A_VENDA, "Revisado", usuario.id);
    const registro = await prisma.auditLog.findFirst({
      where: { entity: "vehicle", entityId: veiculoA.id, action: "UPDATE_STATUS" },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(registro, "registro de auditoria deve existir");
    assert.deepEqual(registro.before, { status: "PREPARACAO" });
    assert.equal(registro.garageId, garagemA.id);
    assert.equal(registro.userId, usuario.id);
  });

  await caso("registro de auditoria não pode ser alterado", async () => {
    const registro = await prisma.auditLog.findFirst({ where: { garageId: garagemA.id } });
    assert.ok(registro);
    await assert.rejects(
      () => prisma.$executeRawUnsafe(`UPDATE audit_logs SET action = 'X' WHERE id = '${registro.id}'`),
      /somente de inserção/
    );
  });

  await caso("registro de auditoria não pode ser removido", async () => {
    const registro = await prisma.auditLog.findFirst({ where: { garageId: garagemA.id } });
    assert.ok(registro);
    await assert.rejects(
      () => prisma.$executeRawUnsafe(`DELETE FROM audit_logs WHERE id = '${registro.id}'`),
      /somente de inserção/
    );
  });

  console.log(`\n${passou} casos de integração passaram.\n`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    // Limpeza: remove as garagens criadas nesta execução (cascata remove vínculos e veículos).
    // Os registros de auditoria são imutáveis e permanecem; isso é esperado.
    if (criadosGarageIds.length) {
      await prisma.vehicleExpense.deleteMany({ where: { garageId: { in: criadosGarageIds } } });
      await prisma.vehicle.deleteMany({ where: { garageId: { in: criadosGarageIds } } });
      await prisma.garageMember.deleteMany({ where: { garageId: { in: criadosGarageIds } } });
      await prisma.garage.deleteMany({ where: { id: { in: criadosGarageIds } } });
    }
    await prisma.user.deleteMany({ where: { email: { startsWith: `integracao-${sufixo}` } } });
    await prisma.$disconnect();
  });
