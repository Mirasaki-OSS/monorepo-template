# syntax=docker/dockerfile:1
ARG NODE_VERSION=24.22.3-alpine
FROM node:${NODE_VERSION} AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV npm_config_verify_deps_before_run=false
RUN corepack enable && corepack prepare pnpm@10.28.0+sha512.05df71d1421f21399e053fde567cea34d446fa02c76571441bfc1c7956e98e363088982d940465fd34480d4d90a0668bc12362f8aa88000a64e83d0b0e47be48 --activate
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
