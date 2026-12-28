# syntax=docker/dockerfile:1
ARG NODE_VERSION=24.22.3-alpine
FROM node:${NODE_VERSION} AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV npm_config_verify_deps_before_run=false
RUN corepack enable && corepack prepare pnpm@12.31.0+sha512.90cdfee8c65ef9820815252693b0ca14d16bb15283fb5729d82b37dc33c46f69a0dc2539c0cca8a7f737a5a1e20a351d630611ce0809504f824daa7e36f4b9d0 --activate
WORKDIR /app

FROM base AS builder
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* turbo.json tsconfig.json ./
RUN --mount=type=bind,source=.,target=/mnt/workspace,ro \
    node /mnt/workspace/scripts/bash/deploy/copy-app-sources.js /mnt/workspace /app @md-oss/cms
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter "@md-oss/cms..." install --frozen-lockfile --prefer-offline
RUN CMS_DATABASE_URL=postgresql://build:build@localhost:5432/build \
    PAYLOAD_SECRET=build-only-secret-not-for-production-use \
    pnpm --filter "@md-oss/cms" build

FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production PORT=3001 HOSTNAME=0.0.0.0 CMS_MEDIA_DIR=/app/media
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 appuser && \
    mkdir -p /app/media && chown appuser:nodejs /app/media
COPY --from=builder --chown=appuser:nodejs /app/apps/cms/.next/standalone ./
COPY --from=builder --chown=appuser:nodejs /app/apps/cms/.next/static ./apps/cms/.next/static
USER appuser
EXPOSE 3001
CMD ["node", "apps/cms/server.js"]
