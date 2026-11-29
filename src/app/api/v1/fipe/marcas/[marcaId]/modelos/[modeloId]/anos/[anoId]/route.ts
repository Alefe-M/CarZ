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
  { params }: { params: Promise<{ marcaId: string; modeloId: string; anoId: string }> }
) {
  try {
    await requireSession(request);
    const valuation = await FipeService.getValuation(
      (await params).marcaId,
      (await params).modeloId,
      (await params).anoId
    );
    return NextResponse.json(valuation);
  } catch (error: any) {
    if (isNotAuthenticatedError(error)) return unauthorizedResponse();
    return NextResponse.json(
      { error: error.message || "Erro ao consultar avaliação FIPE" },
      { status: 500 }
    );
  }
}
