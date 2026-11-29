import { NextRequest, NextResponse } from "next/server";
import { GarageRole } from "@prisma/client";
import { authorizeGarageRequest } from "@/lib/authorization";
import { CreateInviteSchema } from "@/lib/validations/member.schema";
import { createInvite } from "@/lib/services/membership.service";
import { membershipErrorResponse } from "@/lib/services/membership.errors";

/**
 * Cria um convite. O token é devolvido UMA vez nesta resposta; o admin
 * entrega o link ao convidado (não há envio automático de e-mail).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  try {
    const { garageId } = await params;
    const actor = await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);

    const body = await request.json().catch(() => null);
    const parsed = CreateInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { invite, token } = await createInvite({
      garageId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      email: parsed.data.email,
      role: parsed.data.role,
    });

    return NextResponse.json({ invite, token }, { status: 201 });
  } catch (error) {
    return membershipErrorResponse(error, "POST /members/invites");
  }
}
