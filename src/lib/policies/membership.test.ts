import {
  canAssignRole,
  canChangeRole,
  canRemoveMember,
  higherRole,
  leavesGarageWithoutOwner,
} from "./membership";

function assertEqual(actual: any, expected: any, message: string) {
  if (actual !== expected) {
    console.error(`❌ FALHOU: ${message}. Esperado: ${expected}, Recebido: ${actual}`);
    process.exit(1);
  } else {
    console.log(`✅ PASSOU: ${message}`);
  }
}

console.log("\n==========================================");
console.log("TESTES DE POLÍTICAS DE MEMBROS (CarZ)");
console.log("==========================================\n");

// 1. Último OWNER não pode ser rebaixado nem removido
assertEqual(
  leavesGarageWithoutOwner({ targetRole: "OWNER", nextRole: "ADMIN", ownerCount: 1 }),
  true,
  "1a. Rebaixar o último OWNER é bloqueado"
);
assertEqual(
  leavesGarageWithoutOwner({ targetRole: "OWNER", nextRole: null, ownerCount: 1 }),
  true,
  "1b. Remover o último OWNER é bloqueado"
);
assertEqual(
  leavesGarageWithoutOwner({ targetRole: "OWNER", nextRole: "ADMIN", ownerCount: 2 }),
  false,
  "1c. Rebaixar um OWNER quando há outro OWNER é permitido"
);
assertEqual(
  leavesGarageWithoutOwner({ targetRole: "ADMIN", nextRole: null, ownerCount: 1 }),
  false,
  "1d. Remover ADMIN não afeta a regra de OWNER"
);
assertEqual(
  leavesGarageWithoutOwner({ targetRole: "OWNER", nextRole: "OWNER", ownerCount: 1 }),
  false,
  "1e. Manter OWNER como OWNER não é bloqueado"
);

// 2. ADMIN não atribui OWNER (nem ADMIN, conforme regra de convites)
assertEqual(canAssignRole("ADMIN", "OWNER"), false, "2a. ADMIN não atribui OWNER");
assertEqual(canAssignRole("ADMIN", "ADMIN"), false, "2b. ADMIN não atribui ADMIN");
assertEqual(canAssignRole("ADMIN", "GERENTE"), true, "2c. ADMIN atribui GERENTE");
assertEqual(
  canChangeRole("ADMIN", "VENDEDOR", "OWNER"),
  false,
  "2d. ADMIN não promove VENDEDOR a OWNER"
);
assertEqual(
  canRemoveMember("ADMIN", "OWNER"),
  false,
  "2e. ADMIN não remove OWNER"
);

// 3. OWNER pode atribuir qualquer papel
const allRoles = ["OWNER", "ADMIN", "GERENTE", "VENDEDOR", "MECANICO", "VIEWER"] as const;
let ownerAssignsAll = true;
for (const role of allRoles) {
  if (!canAssignRole("OWNER", role)) ownerAssignsAll = false;
}
assertEqual(ownerAssignsAll, true, "3a. OWNER pode atribuir qualquer papel");
assertEqual(
  canChangeRole("OWNER", "OWNER", "ADMIN"),
  true,
  "3b. OWNER pode rebaixar OWNER quando a regra de último OWNER não se aplica"
);

// 4. Não rebaixar ao aceitar convite
assertEqual(higherRole("GERENTE", "VENDEDOR"), "GERENTE", "4a. higherRole mantém o maior papel");
assertEqual(higherRole("VIEWER", "ADMIN"), "ADMIN", "4b. higherRole promove quando o convite é maior");

console.log("\n✅ Todos os testes de políticas de membros passaram.\n");
