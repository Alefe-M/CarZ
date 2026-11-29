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
  { params }: { params: Promise<{ marcaId: string }> }
) {
  try {
    await requireSession(request);
    const models = await FipeService.getModels((await params).marcaId);
    return NextResponse.json(models);
  } catch (error: any) {
    if (isNotAuthenticatedError(error)) return unauthorizedResponse();
    return NextResponse.json(
      { error: error.message || "Erro ao consultar modelos FIPE" },
      { status: 500 }
    );
  }
}
