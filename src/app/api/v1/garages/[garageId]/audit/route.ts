import { NextRequest, NextResponse } from "next/server";
import { GarageRole } from "@prisma/client";
import prisma from "@/lib/prisma";
import { authorizeGarageRequest, errorStatus } from "@/lib/authorization";
import { recordAudit } from "@/lib/audit";

const TAMANHO_MAXIMO = 100;

/**
 * Leitura paginada da trilha de auditoria da garagem. Exige ADMIN ou OWNER.
 * Cada consulta fica registrada (quem consultou a trilha também é auditado).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ garageId: string }> }) {
  try {
    const { garageId } = await params;
    const ator = await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);

    const url = new URL(request.url);
    const pagina = Math.max(1, Number(url.searchParams.get("pagina")) || 1);
    const tamanho = Math.min(TAMANHO_MAXIMO, Math.max(1, Number(url.searchParams.get("tamanho")) || 25));
    const acao = url.searchParams.get("acao") || undefined;

    const where = { garageId, ...(acao ? { action: acao } : {}) };
    const [total, registros] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (pagina - 1) * tamanho,
        take: tamanho,
      }),
    ]);

    const ids = [...new Set(registros.map((r) => r.userId).filter((id): id is string => !!id))];
    const usuarios = ids.length
      ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })
      : [];
    const porId = new Map(usuarios.map((u) => [u.id, u]));

    await recordAudit(prisma, {
      garageId,
      userId: ator.userId,
      action: "VIEW",
      entity: "audit_log",
      after: { pagina, tamanho, acao: acao ?? null },
    });

    return NextResponse.json({
      total,
      pagina,
      tamanho,
      itens: registros.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        action: r.action,
        entity: r.entity,
        entityId: r.entityId,
        usuario: r.userId ? porId.get(r.userId) ?? null : null,
        before: r.before,
        after: r.after,
      })),
    });
  } catch (error) {
    const status = errorStatus(error);
    if (status === 500) console.error("Erro ao consultar auditoria:", error);
    return NextResponse.json(
      { error: status === 500 ? "Erro interno ao consultar a auditoria." : (error as Error).message },
      { status }
    );
  }
}
