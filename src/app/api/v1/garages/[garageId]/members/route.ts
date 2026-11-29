import { NextRequest, NextResponse } from "next/server";
import { GarageRole } from "@prisma/client";
import { authorizeGarageRequest } from "@/lib/authorization";
import { listMembers } from "@/lib/services/membership.service";
import { membershipErrorResponse } from "@/lib/services/membership.errors";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  try {
    const { garageId } = await params;
    await authorizeGarageRequest(request, garageId, GarageRole.ADMIN);

    const members = await listMembers(garageId);
    return NextResponse.json(members);
  } catch (error) {
    return membershipErrorResponse(error, "GET /members");
  }
}
