import { NextRequest, NextResponse } from "next/server";
import { FipeService } from "@/lib/services/fipe.service";
import {
  isNotAuthenticatedError,
  requireSession,
  unauthorizedResponse,
} from "@/lib/api/require-session";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ marcaId: string; modeloId: string }> }
) {
  try {
    await requireSession(request);
    const years = await FipeService.getYears((await params).marcaId, (await params).modeloId);
    return NextResponse.json(years);
  } catch (error: any) {
    if (isNotAuthenticatedError(error)) return unauthorizedResponse();
    return NextResponse.json(
      { error: error.message || "Erro ao consultar anos FIPE" },
      { status: 500 }
    );
  }
}
