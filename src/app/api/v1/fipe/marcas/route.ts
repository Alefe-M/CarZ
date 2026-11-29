import { NextRequest, NextResponse } from "next/server";
import { FipeService } from "@/lib/services/fipe.service";
import {
  isNotAuthenticatedError,
  requireSession,
  unauthorizedResponse,
} from "@/lib/api/require-session";

// FIPE is an external, cached runtime dependency; never contact it while building.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireSession(request);
    const brands = await FipeService.getBrands();
    return NextResponse.json(brands);
  } catch (error: any) {
    if (isNotAuthenticatedError(error)) return unauthorizedResponse();
    return NextResponse.json(
      { error: error.message || "Erro ao consultar marcas FIPE" },
      { status: 500 }
    );
  }
}
