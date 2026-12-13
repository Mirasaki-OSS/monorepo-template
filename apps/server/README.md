# @md-oss/server

Hono-based HTTP server for the monorepo template.

## Table of Contents

- [Overview](#overview)
- [Development](#development)
- [Trusted Proxies](#trusted-proxies)
- [Routes](#routes)
- [Structure](#structure)

**📖 For Cloudflare proxy configuration, see [docs/cloudflare-proxies.md](./docs/cloudflare-proxies.md)**

## Overview

This app hosts the server-side runtime for the template. It wires together:

- Hono for the HTTP application and middleware stack
- `@hono/trpc-server` for the tRPC transport
- `@md-oss/api` for routers and request context
- `@md-oss/auth` for Better Auth handlers

## Development

```bash
pnpm --filter @md-oss/server dev
pnpm --filter @md-oss/server build
pnpm --filter @md-oss/server start
pnpm --filter @md-oss/server typecheck
```

The server listens on `SERVER_PORT` and applies CORS using `CORS_ORIGIN` from its environment module.

## Trusted Proxies

The server uses one client IP policy for all routes, including general rate
limits, frontend error reporting, and Better Auth. By default no proxies are
trusted and the socket peer is used as the client address. To distinguish
clients behind proxies, set `TRUSTED_PROXIES` to a comma-separated list of their
socket IPs or CIDRs, for example `10.0.0.10/32,2001:db8:1::10/128`.

### Auto-fetching Cloudflare IPs

For Cloudflare proxy support, use `TRUSTED_PROXIES` with the special directive
`allow:cloudflare:1` to automatically fetch and cache Cloudflare's IP ranges:

```bash
# In your env file
TRUSTED_PROXIES="allow:cloudflare:1"
```

The app fetches Cloudflare's official IP list from https://www.cloudflare.com/ips/
and caches it for 24 hours (as recommended by Cloudflare). If fetching fails, a
sensible fallback list is used automatically.

You can also combine this with other proxies:

```bash
TRUSTED_PROXIES="allow:cloudflare:1,10.0.0.0/8"
```

### Configuration Details

Invalid configuration prevents startup.

When the socket peer is trusted, the server walks `X-Forwarded-For` from right
to left until the first untrusted address. Entries must be bare IPv4 or IPv6
addresses. A malformed entry in the trusted portion is rejected with HTTP 400;
a missing header falls back to the socket peer. If the socket address is
unavailable, the server returns HTTP 503. Downstream handlers receive the
resolved address as `X-Forwarded-For`; `X-Real-IP`, `CF-Connecting-IP`, and
`CF_Clearance` headers are removed. This policy does not enable trust for
forwarded host or protocol headers.

Only trust addresses controlled exclusively by your proxies, and ensure the
server cannot be reached through a trusted address by bypassing those proxies
(including via Docker port forwarding). Each proxy must replace untrusted
forwarding headers or append the actual address of its immediate peer. Without
this configuration, proxied clients share the proxy's limit; an overly broad
trust list or incorrectly configured proxy lets clients spoof their addresses.
Configure additional per-client rate limiting and bot protection at the edge.

## Routes

The current application surface is intentionally small:

- `GET /` returns a plain `OK` response for a basic health probe.
- `GET /openapi.json` serves the OpenAPI document for the server's HTTP endpoints.
- `GET|POST /api/auth/*` delegates to the Better Auth handler.
- `GET /api/auth/open-api/generate-schema` exposes the configured Better Auth
  OpenAPI schema publicly; its standalone Scalar reference is disabled. The
  web documentation renders it at `/docs/apps/server/auth-api-reference`.
- `POST /api/v1/frontend-errors` accepts browser error reports from the
  configured `CORS_ORIGIN`, including from unauthenticated visitors. It requires JSON
  and returns `204` on acceptance, `400`/`413`/`415` for invalid input, `403`
  for an unapproved origin, `429` when limited, and `503` if the limiter is
  unavailable.

> [!NOTE]
> The API exposes a tRPC interface at `/api/v1/trpc/*`, which is defined in [`@md-oss/api`](/docs/packages/api).

### Frontend error reporting

The endpoint accepts only `name` (up to 128 characters), `message` (2,048),
optional `stack` (8,192), and optional Next.js `digest` (256). The request body
is limited to 64 KiB. Reports are logged as untrusted structured data by a
frontend error-reporting child logger; no cookies, request headers, or page URL
are intentionally included. Messages and stacks can nevertheless contain
sensitive data. Avoid putting secrets in errors and apply appropriate log
access and retention policies.

Redis is required for this endpoint, independently of `RATE_LIMIT_ENABLED`.
It enforces a shared limit of 120 admitted requests per fixed 60-second window
and 10 requests per client address per fixed 60-second window, and fails closed
if Redis is unavailable.

Origin checks and these limits reduce abuse but cannot prevent a determined
client from forging reports or exhausting the shared quota. Do not treat
reported content as trusted server logs.

The Redis-backed limiter test runs with `pnpm --filter @md-oss/server test`
and skips if `redis-server` is not installed.

## Structure

- `src/index.ts` starts the Node server and handles graceful shutdown.
- `src/app.ts` configures middleware, CORS, auth routing, and tRPC routing.
- `src/env.ts` validates runtime configuration.
- `@md-oss/api`, `@md-oss/auth`, and `@md-oss/db` provide the shared application logic used by the server.

## Object storage

The server mounts the avatar storage controller at `/api/v1/storage`. It uses
`NEXT_PUBLIC_API_URL` for public URLs, `CORS_ORIGIN` for write-origin checks,
and the authenticated session for ownership. See
[`@md-oss/object-storage`](../../vendor/object-storage/README.md) for storage
persistence, upload limits, access controls, and deployment requirements.
