# Build with Buildx --platform linux/arm64; both stages run on the target Debian architecture.
FROM node:26.13.1-bookworm-slim AS builder
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY shared/package.json shared/package.json
COPY app/package.json app/package.json
COPY prisma.config.ts ./
COPY backend/prisma backend/prisma
RUN npm ci
COPY tsconfig.base.json ./
COPY shared shared
COPY backend backend
RUN npm run build -w @destrabe/shared \
    && npx prisma generate --schema=backend/prisma/schema.prisma \
    && npm run build -w @destrabe/backend

FROM node:26.13.1-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY shared/package.json shared/package.json
COPY app/package.json app/package.json
COPY prisma.config.ts ./
COPY backend/prisma backend/prisma
RUN npm ci --omit=dev --workspace=@destrabe/backend --workspace=@destrabe/shared \
    && npx prisma generate --schema=backend/prisma/schema.prisma
COPY --from=builder /srv/shared/dist shared/dist
COPY --from=builder /srv/backend/dist backend/dist
COPY docs/legal docs/legal
COPY --chmod=755 backend/docker-entrypoint.sh backend/docker-entrypoint.sh
USER node
EXPOSE 3000
# La base slim no trae curl ni wget: el healthcheck usa node (liveness, DCC-29).
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# Node como PID 1 (sin npm en medio) para recibir SIGTERM; ver el script.
CMD ["/srv/backend/docker-entrypoint.sh"]
