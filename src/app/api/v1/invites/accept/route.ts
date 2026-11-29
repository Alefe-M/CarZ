import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/authorization";
import { AcceptInviteSchema } from "@/lib/validations/member.schema";
import { acceptInvite } from "@/lib/services/membership.service";
import { membershipErrorResponse } from "@/lib/services/membership.errors";

export async function POST(request: NextRequest) {
  try {
    const userId = await getRequestUserId(request);

    const body = await request.json().catch(() => null);
    const parsed = AcceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const result = await acceptInvite({ userId, token: parsed.data.token });
    return NextResponse.json(result);
  } catch (error) {
    return membershipErrorResponse(error, "POST /invites/accept");
  }
}
