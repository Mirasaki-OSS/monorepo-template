# @md-oss/api

tRPC router primitives, context creation, and shared API surface for the monorepo.

## Table of Contents

- [Overview](#overview)
- [Exports](#exports)
- [Usage](#usage)
- [Development](#development)

## Overview

This package centralizes the shared API layer used by the server and any consumers that need the application router types. It defines the base tRPC instance, request context creation, and the root router exported to the Hono server.

## Exports

The package currently exposes:

- `createTRPCRouter`, `publicProcedure`, and `protectedProcedure` from the root module
- `createContext` and `Context` from `@md-oss/api/context`
- `appRouter` and `AppRouter` from `@md-oss/api/routers`
- `createFrontendErrorReportRouter` from the root module for mounting the
  browser error-reporting controller with an origin and rate-limit policy
- validated environment helpers from `@md-oss/api/env`
- shared type exports from `@md-oss/api/types`
- the OpenAPI contract for the server's HTTP endpoints from
  `@md-oss/api/openapi` (also served by `@md-oss/server` at `/openapi.json`)

The OpenAPI document covers the server's direct HTTP routes. The tRPC API is
described by the `AppRouter` type and is mounted separately at `/api/v1/trpc`.

## Usage

```typescript
import {
	createTRPCRouter,
	publicProcedure,
	protectedProcedure,
} from '@md-oss/api';

export const exampleRouter = createTRPCRouter({
	ping: publicProcedure.query(() => 'pong'),
	me: protectedProcedure.query(({ ctx }) => ctx.session.user),
});
```

```typescript
import { appRouter } from '@md-oss/api/routers';
import { createContext } from '@md-oss/api/context';
```

## Development

```bash
pnpm --filter @md-oss/api dev
pnpm --filter @md-oss/api build
pnpm --filter @md-oss/api typecheck
pnpm --filter @md-oss/api test
```
