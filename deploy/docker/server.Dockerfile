# syntax=docker/dockerfile:1

ARG NODE_VERSION=24.11.1-alpine

# =====================================================
# Base image with Node.js and pnpm setup
# =====================================================
FROM node:${NODE_VERSION} AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
# Parallel recursive builds race on node_modules/.pnpm-workspace-state-v1.json
ENV npm_config_verify_deps_before_run=false
RUN corepack enable && corepack prepare pnpm@12.31.0+sha512.90cdfee8c65ef9820815252693b0ca14d16bb15283fb5729d82b37dc33c46f69a0dc2539c0cca8a7f737a5a1e20a351d630611ce0809504f824daa7e36f4b9d0 --activate
WORKDIR /app

# =====================================================
# Lockfile-only fetch layer for fast dependency caching
# =====================================================
FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY scripts/bash/deploy/copy-workspace-manifests.sh /usr/local/bin/copy-workspace-manifests
RUN chmod +x /usr/local/bin/copy-workspace-manifests
RUN --mount=type=bind,source=.,target=/mnt/workspace,ro \
    --mount=type=cache,id=pnpm,target=/pnpm/store \
    /usr/local/bin/copy-workspace-manifests /mnt/workspace /app && \
    pnpm fetch --frozen-lockfile --filter "@md-oss/server..."

# =====================================================
# Builder: Install dependencies, build, and deploy app
# =====================================================
FROM base AS builder
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* turbo.json tsconfig.json ./
RUN --mount=type=bind,source=.,target=/mnt/workspace,ro \
    node /mnt/workspace/scripts/bash/deploy/copy-app-sources.js /mnt/workspace /app @md-oss/server
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter "@md-oss/server..." install --frozen-lockfile --prefer-offline
RUN pnpm --filter "@md-oss/server..." build
RUN pnpm config set --location=project injectWorkspacePackages true
RUN pnpm --filter "@md-oss/server" --prod deploy /prod

# =====================================================
# Runner: Final image with only production dependencies and built app
# =====================================================
FROM node:${NODE_VERSION} AS runner
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 appuser
COPY --from=builder --chown=appuser:nodejs /prod ./
USER appuser
CMD ["node", "./dist/index.cjs"]
