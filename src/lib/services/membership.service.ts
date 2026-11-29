import crypto from "crypto";
import { Prisma, type GarageRole } from "@prisma/client";
import prisma from "@/lib/prisma";
import { MembershipError } from "./membership.errors";
import { recordAudit } from "@/lib/audit";
import {
  canAssignRole,
  canChangeRole,
  canRemoveMember,
  higherRole,
  leavesGarageWithoutOwner,
  type RoleName,
} from "@/lib/policies/membership";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type Tx = Prisma.TransactionClient;

/**
 * Trava a linha da garagem até o fim da transação. Serializa alterações de
 * membros da mesma garagem, evitando que duas requisições concorrentes
 * deixem a garagem sem OWNER.
 */
async function lockGarage(tx: Tx, garageId: string) {
  await tx.$queryRaw`SELECT id FROM garages WHERE id = ${garageId} FOR UPDATE`;
}

export async function createInvite(input: {
  garageId: string;
  actorUserId: string;
  actorRole: GarageRole;
  email: string;
  role: GarageRole;
}) {
  const { garageId, actorUserId, actorRole, email, role } = input;

  if (!canAssignRole(actorRole, role)) {
    throw new MembershipError(403, "Apenas o OWNER pode convidar com os papéis OWNER ou ADMIN.");
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    const membership = await prisma.garageMember.findUnique({
      where: { garageId_userId: { garageId, userId: existingUser.id } },
      select: { id: true },
    });
    if (membership) {
      throw new MembershipError(409, "Este e-mail já é membro da garagem.");
    }
  }

  const pending = await prisma.garageInvite.findFirst({
    where: { garageId, email, status: "PENDENTE", expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  if (pending) {
    throw new MembershipError(409, "Já existe um convite pendente para este e-mail.");
  }

  // Token é mostrado apenas nesta resposta; listagens nunca o devolvem.
  const token = crypto.randomBytes(32).toString("hex");
  const invite = await prisma.$transaction(async (tx) => {
  const created = await tx.garageInvite.create({
    data: {
      garageId,
      email,
      role,
      token,
      status: "PENDENTE",
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      invitedByUserId: actorUserId,
    },
    select: { id: true, email: true, role: true, status: true, expiresAt: true },
  });
  await recordAudit(tx, { garageId, userId: actorUserId, action: "INVITE_CREATE", entity: "garage_invite", entityId: created.id, after: { email, role } });
  return created;
  });

  return { invite, token };
}

export async function listMembers(garageId: string) {
  const members = await prisma.garageMember.findMany({
    where: { garageId },
    select: {
      userId: true,
      role: true,
      joinedAt: true,
      user: { select: { name: true, email: true } },
    },
    orderBy: { joinedAt: "asc" },
  });

  return members.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    joinedAt: m.joinedAt,
  }));
}

export async function changeMemberRole(input: {
  garageId: string;
  actorUserId: string;
  actorRole: GarageRole;
  targetUserId: string;
  newRole: RoleName;
}) {
  const { garageId, actorUserId, actorRole, targetUserId, newRole } = input;

  return prisma.$transaction(async (tx) => {
    await lockGarage(tx, garageId);

    const target = await tx.garageMember.findUnique({
      where: { garageId_userId: { garageId, userId: targetUserId } },
      select: { id: true, role: true, userId: true },
    });
    if (!target) {
      throw new MembershipError(404, "Membro não encontrado nesta garagem.");
    }

    if (!canChangeRole(actorRole, target.role, newRole)) {
      throw new MembershipError(403, "Você não pode alterar este membro para o papel informado.");
    }

    if (target.role === newRole) {
      return { userId: target.userId, role: target.role };
    }

    const ownerCount =
      target.role === "OWNER"
        ? await tx.garageMember.count({ where: { garageId, role: "OWNER" } })
        : 0;
    if (leavesGarageWithoutOwner({ targetRole: target.role, nextRole: newRole, ownerCount })) {
      throw new MembershipError(409, "A garagem precisa ter pelo menos um OWNER.");
    }

    const updated = await tx.garageMember.update({
      where: { id: target.id },
      data: { role: newRole },
      select: { userId: true, role: true },
    });
    await recordAudit(tx, { garageId, userId: actorUserId, action: "ROLE_CHANGE", entity: "garage_member", entityId: targetUserId, before: { role: target.role }, after: { role: newRole } });
    return updated;
  });
}

export async function removeMember(input: {
  garageId: string;
  actorUserId: string;
  actorRole: GarageRole;
  targetUserId: string;
}) {
  const { garageId, actorUserId, actorRole, targetUserId } = input;

  return prisma.$transaction(async (tx) => {
    await lockGarage(tx, garageId);

    const target = await tx.garageMember.findUnique({
      where: { garageId_userId: { garageId, userId: targetUserId } },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new MembershipError(404, "Membro não encontrado nesta garagem.");
    }

    if (!canRemoveMember(actorRole, target.role)) {
      throw new MembershipError(403, "Você não pode remover este membro.");
    }

    const ownerCount =
      target.role === "OWNER"
        ? await tx.garageMember.count({ where: { garageId, role: "OWNER" } })
        : 0;
    if (leavesGarageWithoutOwner({ targetRole: target.role, nextRole: null, ownerCount })) {
      throw new MembershipError(409, "A garagem precisa ter pelo menos um OWNER.");
    }

    await recordAudit(tx, { garageId, userId: actorUserId, action: "MEMBER_REMOVE", entity: "garage_member", entityId: targetUserId, before: { role: target.role } });
    await tx.garageMember.delete({ where: { id: target.id } });
    return { userId: targetUserId };
  });
}

export async function acceptInvite(input: { userId: string; token: string }) {
  const { userId, token } = input;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user) {
    throw new MembershipError(401, "Não autenticado.");
  }

  const invite = await prisma.garageInvite.findUnique({
    where: { token },
    select: { id: true, garageId: true, email: true, role: true, status: true, expiresAt: true },
  });
  if (!invite) {
    throw new MembershipError(404, "Convite não encontrado.");
  }
  if (invite.status !== "PENDENTE") {
    throw new MembershipError(409, "Este convite já foi utilizado, recusado ou expirado.");
  }
  if (invite.expiresAt.getTime() <= Date.now()) {
    await prisma.garageInvite.updateMany({
      where: { id: invite.id, status: "PENDENTE" },
      data: { status: "EXPIRADO" },
    });
    throw new MembershipError(410, "Este convite expirou.");
  }
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
    throw new MembershipError(403, "Este convite foi enviado para outro e-mail.");
  }

  return prisma.$transaction(async (tx) => {
    // Reivindica o convite de forma atômica: só uma aceitação concorrente vence.
    const claimed = await tx.garageInvite.updateMany({
      where: { id: invite.id, status: "PENDENTE" },
      data: { status: "ACEITO" },
    });
    if (claimed.count === 0) {
      throw new MembershipError(409, "Este convite já foi utilizado, recusado ou expirado.");
    }

    const existing = await tx.garageMember.findUnique({
      where: { garageId_userId: { garageId: invite.garageId, userId } },
      select: { id: true, role: true },
    });

    let role: RoleName;
    if (existing) {
      // Quem já é membro nunca é rebaixado pelo convite: mantém o maior papel.
      role = higherRole(existing.role, invite.role);
      if (role !== existing.role) {
        await tx.garageMember.update({ where: { id: existing.id }, data: { role } });
      }
    } else {
      role = invite.role;
      await tx.garageMember.create({
        data: { garageId: invite.garageId, userId, role },
      });
    }

    await recordAudit(tx, { garageId: invite.garageId, userId, action: "INVITE_ACCEPT", entity: "garage_invite", entityId: invite.id, after: { role } });
    return { garageId: invite.garageId, role, status: "ACEITO" as const };
  });
}
