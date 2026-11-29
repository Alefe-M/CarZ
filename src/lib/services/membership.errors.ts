import { NextResponse } from "next/server";
import { errorStatus } from "@/lib/authorization";

/** Erro de regra de negócio com mensagem em português, segura para devolver ao cliente. */
export class MembershipError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MembershipError";
    this.status = status;
  }
}

// Mensagens de autenticação/autorização lançadas por authorization.ts e tenant.ts.
const AUTH_MESSAGE_PREFIXES = [
  "Não autenticado.",
  "Acesso negado",
  "Permissão insuficiente",
  "Identificador de Garagem",
];

/**
 * Converte qualquer erro de uma rota de membros em resposta HTTP.
 * Erros desconhecidos são logados e devolvem 500 genérico, sem vazar a mensagem interna.
 */
export function membershipErrorResponse(error: unknown, context: string): NextResponse {
  if (error instanceof MembershipError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof Error && AUTH_MESSAGE_PREFIXES.some((p) => error.message.startsWith(p))) {
    return NextResponse.json({ error: error.message }, { status: errorStatus(error) });
  }

  console.error(`[membros] ${context}:`, error);
  return NextResponse.json(
    { error: "Erro interno ao processar a solicitação." },
    { status: 500 }
  );
}
