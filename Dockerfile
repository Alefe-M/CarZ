# syntax=docker/dockerfile:1.7
# Imagem única do CarZ (Next.js: frontend + API /api/v1) com três alvos:
#   - runner:   imagem de execução (standalone, usuário não-root)
#   - migrate:  executa `prisma migrate deploy` antes de subir a aplicação
#   - base:     intermediária de build

ARG NODE_VERSION=20-bookworm-slim

# ---------- base: dependências de sistema exigidas pelo engine do Prisma ----------
FROM node:${NODE_VERSION} AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# ---------- deps: instala todas as dependências (inclui dev para o build) ----------
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- build: gera o Prisma Client e o build standalone do Next ----------
FROM base AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# ---------- migrate: CLI do Prisma completa para rodar as migrações ----------
FROM base AS migrate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/package.json ./package.json
CMD ["npx", "prisma", "migrate", "deploy"]

# ---------- runner: imagem final da aplicação ----------
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN groupadd --gid 1001 nodejs \
 && useradd --uid 1001 --gid nodejs --no-create-home nextjs

COPY --from=build --chown=nextjs:nodejs /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
