import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/authorization";

const NOT_AUTHENTICATED_MESSAGE = "Não autenticado.";

/**
 * Exige uma sessão válida. Lança Error("Não autenticado.") quando não há sessão.
 * Use dentro de um try/catch e devolva `unauthorizedResponse()` quando
 * `isNotAuthenticatedError(error)` for verdadeiro.
 */
export async function requireSession(request: NextRequest): Promise<string> {
  return getRequestUserId(request);
}

export function isNotAuthenticatedError(error: unknown): boolean {
  return error instanceof Error && error.message === NOT_AUTHENTICATED_MESSAGE;
}

export function unauthorizedResponse(): NextResponse {
  return NextResponse.json({ error: NOT_AUTHENTICATED_MESSAGE }, { status: 401 });
}
