import { cookies } from "next/headers";
import jwt from "jsonwebtoken";
import { getAuthSecret } from "@/lib/env";

/**
 * Retorna o id do usuário da sessão atual (cookie `carz_session`) ou null.
 * Uso exclusivo em Server Components e layouts/páginas no servidor.
 */
export async function getSessionUserId(): Promise<string | null> {
  const token = (await cookies()).get("carz_session")?.value;
  if (!token) return null;
  const secret = getAuthSecret();

  try {
    const payload = jwt.verify(token, secret) as jwt.JwtPayload;
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
