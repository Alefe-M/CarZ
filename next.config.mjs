/** @type {import('next').NextConfig} */

// Cabeçalhos de segurança para todas as respostas.
// Content-Security-Policy fica de fora de propósito: o Next usa scripts inline,
// e uma CSP mal configurada quebra a aplicação. Pendência: nonce ou report-only.
const securityHeaders = [
  // Informativo: o TLS é terminado pela Cloudflare.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  reactStrictMode: true,
  // Gera .next/standalone com apenas as dependências de runtime (imagem Docker enxuta).
  output: "standalone",
  // Remove o cabeçalho x-powered-by: Next.js.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
