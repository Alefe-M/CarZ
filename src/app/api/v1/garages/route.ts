import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { CreateGarageSchema } from "@/lib/validations/garage.schema";
import { GarageRole } from "@prisma/client";
import { getRequestUserId, errorStatus } from "@/lib/authorization";
import { recordAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    const userId = await getRequestUserId(request);

    const memberships = await prisma.garageMember.findMany({
      where: { userId },
      include: { garage: true },
      orderBy: { joinedAt: "asc" },
    });

    return NextResponse.json(memberships);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao listar garagens" },
      { status: errorStatus(error) }
    );
  }
}

/**
 * Cria uma garagem. O usuário autenticado vira OWNER (administrador) dela.
 * Um mesmo usuário pode criar e administrar quantas garagens quiser.
 */
export async function POST(request: NextRequest) {
  let userId: string;
  try {
    userId = await getRequestUserId(request);
  } catch (error) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const parsed = CreateGarageSchema.safeParse(body);
  if (!parsed.success) {
    const primeira = parsed.error.issues[0]?.message ?? "Dados inválidos.";
    return NextResponse.json(
      { error: primeira, details: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })) },
      { status: 400 }
    );
  }

  try {
    const garage = await prisma.$transaction(async (tx) => {
      const newGarage = await tx.garage.create({ data: parsed.data });

      await tx.garageMember.create({
        data: { garageId: newGarage.id, userId, role: GarageRole.OWNER },
      });

      await recordAudit(tx, {
        garageId: newGarage.id,
        userId,
        action: "CREATE",
        entity: "garage",
        entityId: newGarage.id,
        after: { name: newGarage.name, slug: newGarage.slug },
      });

      return newGarage;
    });

    return NextResponse.json(garage, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Este endereço (slug) já está em uso por outra garagem. Escolha outro nome." },
        { status: 409 }
      );
    }
    console.error("Erro ao criar garagem:", error);
    return NextResponse.json({ error: "Erro interno ao criar a garagem." }, { status: 500 });
  }
}
