/**
 * Validação de configuração sensível. Falha cedo, no boot do servidor,
 * em vez de aceitar segredos fracos ou de exemplo.
 */

const PLACEHOLDER_PATTERN = /troque|change_in_production|carz_super_secret|example|exemplo/i;
const MIN_SECRET_LENGTH = 32;

export function validateAuthSecret(secret: string | undefined): string {
  if (!secret) {
    throw new Error("NEXTAUTH_SECRET não configurado.");
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`NEXTAUTH_SECRET muito curto: use pelo menos ${MIN_SECRET_LENGTH} caracteres (openssl rand -base64 48).`);
  }
  if (PLACEHOLDER_PATTERN.test(secret)) {
    throw new Error("NEXTAUTH_SECRET parece ser um valor de exemplo. Gere um novo segredo.");
  }
  return secret;
}

/** Segredo de sessão validado. Usar em todo ponto que assina ou verifica o cookie. */
export function getAuthSecret(): string {
  return validateAuthSecret(process.env.NEXTAUTH_SECRET);
}
