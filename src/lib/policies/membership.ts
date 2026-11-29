import type { GarageRole } from "@prisma/client";

/**
 * Regras puras de gestão de membros da garagem (sem acesso a banco).
 *
 * A hierarquia espelha ROLE_HIERARCHY de src/lib/tenant.ts. Não importamos
 * tenant.ts aqui para que este módulo continue puro e testável sem Prisma.
 */
export type RoleName = GarageRole;

const RANK: Record<RoleName, number> = {
  OWNER: 100,
  ADMIN: 80,
  GERENTE: 60,
  VENDEDOR: 40,
  MECANICO: 30,
  VIEWER: 10,
};

/** Devolve o maior dos dois papéis (usado ao aceitar convite de quem já é membro). */
export function higherRole(a: RoleName, b: RoleName): RoleName {
  return RANK[a] >= RANK[b] ? a : b;
}

/**
 * Quem pode atribuir um papel a alguém (convite ou alteração de papel).
 * - OWNER: pode atribuir qualquer papel.
 * - ADMIN: pode atribuir papéis abaixo de ADMIN (nunca OWNER nem ADMIN).
 * - Demais papéis não gerenciam membros.
 */
export function canAssignRole(actorRole: RoleName, targetRole: RoleName): boolean {
  if (actorRole === "OWNER") return true;
  if (actorRole === "ADMIN") return targetRole !== "OWNER" && targetRole !== "ADMIN";
  return false;
}

/**
 * Quem pode alterar ou remover um membro que hoje tem `currentRole`.
 * - OWNER: pode mexer em qualquer membro.
 * - ADMIN: só mexe em membros abaixo de ADMIN.
 */
export function canManageMember(actorRole: RoleName, currentRole: RoleName): boolean {
  if (actorRole === "OWNER") return true;
  if (actorRole === "ADMIN") return currentRole !== "OWNER" && currentRole !== "ADMIN";
  return false;
}

/** Alterar papel exige poder sobre o membro atual e poder atribuir o novo papel. */
export function canChangeRole(
  actorRole: RoleName,
  currentRole: RoleName,
  newRole: RoleName
): boolean {
  return canManageMember(actorRole, currentRole) && canAssignRole(actorRole, newRole);
}

export function canRemoveMember(actorRole: RoleName, currentRole: RoleName): boolean {
  return canManageMember(actorRole, currentRole);
}

/**
 * Verdadeiro quando a mudança deixaria a garagem sem nenhum OWNER.
 * `nextRole` é null quando o membro será removido.
 * `ownerCount` é o total de OWNERs atual da garagem (incluindo o alvo).
 */
export function leavesGarageWithoutOwner(input: {
  targetRole: RoleName;
  nextRole: RoleName | null;
  ownerCount: number;
}): boolean {
  const { targetRole, nextRole, ownerCount } = input;
  return targetRole === "OWNER" && nextRole !== "OWNER" && ownerCount <= 1;
}
