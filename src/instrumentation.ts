/**
 * Executado uma vez quando o servidor Node sobe. Impede o start com configuração insegura.
 * Não roda durante `next build` (a imagem Docker é construída sem segredos).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { getAuthSecret } = await import("@/lib/env");
  getAuthSecret();
}
