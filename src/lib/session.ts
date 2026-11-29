import { cookies } from "next/headers";
import jwt from "jsonwebtoken";

/**
 * Retorna o id do usuário da sessão atual (cookie `carz_session`) ou null.
 * Uso exclusivo em Server Components e layouts/páginas no servidor.
 */
export async function getSessionUserId(): Promise<string | null> {
  const token = cookies().get("carz_session")?.value;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!token || !secret) return null;

  try {
    const payload = jwt.verify(token, secret) as jwt.JwtPayload;
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
