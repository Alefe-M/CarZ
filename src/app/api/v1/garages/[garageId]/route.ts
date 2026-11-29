import { NextRequest, NextResponse } from "next/server";
import { GarageRole } from "@prisma/client";
import prisma from "@/lib/prisma";
import { authorizeGarageRequest, errorStatus } from "@/lib/authorization";
import { recordAudit } from "@/lib/audit";
import { UpdateGarageSchema } from "@/lib/validations/garage-update.schema";

const CAMPOS = ["name", "documentCnpjCpf", "phone", "email", "address", "city", "state"] as const;

/** Dados completos da garagem para a administração. Exige ADMIN ou OWNER. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ garageId: string }> }) {
  try {
    const { garageId } = await params;
    await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);
    const garagem = await prisma.garage.findUnique({
      where: { id: garageId },
      select: { id: true, name: true, slug: true, documentCnpjCpf: true, phone: true, email: true, address: true, city: true, state: true },
    });
    if (!garagem) return NextResponse.json({ error: "Garagem não encontrada." }, { status: 404 });
    return NextResponse.json(garagem);
  } catch (error) {
    const status = errorStatus(error);
    return NextResponse.json({ error: status === 500 ? "Erro interno ao carregar a garagem." : (error as Error).message }, { status });
  }
}

/** Atualiza os dados da garagem. Exige ADMIN ou OWNER. Registra valores anteriores e novos. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ garageId: string }> }) {
  try {
    const { garageId } = await params;
    const ator = await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);

    const parsed = UpdateGarageSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const atual = await prisma.garage.findUnique({ where: { id: garageId } });
    if (!atual) return NextResponse.json({ error: "Garagem não encontrada." }, { status: 404 });

    const alteracoes = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined)
    ) as Record<string, string>;
    if (alteracoes.state) alteracoes.state = alteracoes.state.toUpperCase();

    const antes: Record<string, unknown> = {};
    const depois: Record<string, unknown> = {};
    for (const campo of CAMPOS) {
      if (!(campo in alteracoes)) continue;
      const anterior = (atual as Record<string, unknown>)[campo] ?? null;
      const novo = alteracoes[campo] === "" ? null : alteracoes[campo];
      if (String(anterior ?? "") !== String(novo ?? "")) {
        antes[campo] = anterior;
        depois[campo] = novo;
      }
    }

    const garagem = await prisma.$transaction(async (tx) => {
      const atualizada = await tx.garage.update({ where: { id: garageId }, data: depois });
      if (Object.keys(depois).length > 0) {
        await recordAudit(tx, {
          garageId,
          userId: ator.userId,
          action: "UPDATE",
          entity: "garage",
          entityId: garageId,
          before: antes,
          after: depois,
        });
      }
      return atualizada;
    });

    return NextResponse.json(garagem);
  } catch (error) {
    const status = errorStatus(error);
    if (status === 500) console.error("Erro ao atualizar garagem:", error);
    return NextResponse.json(
      { error: status === 500 ? "Erro interno ao atualizar a garagem." : (error as Error).message },
      { status }
    );
  }
}
