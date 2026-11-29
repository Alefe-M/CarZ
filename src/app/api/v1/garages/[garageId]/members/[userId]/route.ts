import { NextRequest, NextResponse } from "next/server";
import { GarageRole } from "@prisma/client";
import { authorizeGarageRequest } from "@/lib/authorization";
import { UpdateMemberRoleSchema } from "@/lib/validations/member.schema";
import { changeMemberRole, removeMember } from "@/lib/services/membership.service";
import { membershipErrorResponse } from "@/lib/services/membership.errors";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string; userId: string }> }
) {
  try {
    const { garageId, userId } = await params;
    const actor = await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);

    const body = await request.json().catch(() => null);
    const parsed = UpdateMemberRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const member = await changeMemberRole({
      garageId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      targetUserId: userId,
      newRole: parsed.data.role,
    });
    return NextResponse.json(member);
  } catch (error) {
    return membershipErrorResponse(error, "PATCH /members/[userId]");
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string; userId: string }> }
) {
  try {
    const { garageId, userId } = await params;
    const actor = await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);

    const result = await removeMember({
      garageId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      targetUserId: userId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return membershipErrorResponse(error, "DELETE /members/[userId]");
  }
}
