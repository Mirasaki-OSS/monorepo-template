import { trpcServer } from '@hono/trpc-server';
import {
	createFrontendErrorReportRouter,
	createObjectStorageRouter,
} from '@md-oss/api';
import { auth } from '@md-oss/api/auth';
import { createContext } from '@md-oss/api/context';
import openapiDocument from '@md-oss/api/openapi';
import { appRouter } from '@md-oss/api/routers';
import {
	AVATAR_PROFILE_NAME,
	DEFAULT_OBJECT_STORAGE_PATH,
	defaultStorageBaseUrl,
} from '@md-oss/object-storage';
import {
	AvatarStorageConfig,
	createObjectStorage,
} from '@md-oss/object-storage/server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { parsedEnv } from './env';
import {
	createClientIpMiddleware,
	expandTrustedProxiesConfig,
} from './lib/client-ip';
import { checkFrontendErrorRateLimit } from './lib/frontend-error-rate-limit';
import { dynamicRateLimitMiddleware } from './lib/rate-limit';

const app = new Hono();

let expandedProxies = parsedEnv.TRUSTED_PROXIES;
expandTrustedProxiesConfig(parsedEnv.TRUSTED_PROXIES).then((expanded) => {
	expandedProxies = expanded;
});

app.use('/*', (context, next) =>
	createClientIpMiddleware(expandedProxies)(context, next)
);

const isFrontendErrorsPath = (path: string) =>
	path === '/api/v1/frontend-errors';

const requestLogger = logger();

app.use('/*', (context, next) =>
	isFrontendErrorsPath(context.req.path) ? next() : requestLogger(context, next)
);
app.use('/*', (context, next) =>
	isFrontendErrorsPath(context.req.path)
		? next()
		: dynamicRateLimitMiddleware(context, next)
);

app.use(
	'/*',
	cors({
		origin: parsedEnv.CORS_ORIGIN,
		allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
		allowHeaders: ['Content-Type', 'Authorization', 'X-Captcha-Response'],
		credentials: true,
	})
);

app.route(
	'/api/v1/frontend-errors',
	createFrontendErrorReportRouter({
		allowedOrigin: parsedEnv.CORS_ORIGIN,
		checkRateLimit: checkFrontendErrorRateLimit,
	})
);

app.route(
	DEFAULT_OBJECT_STORAGE_PATH,
	createObjectStorageRouter({
		storage: createObjectStorage({
			[AVATAR_PROFILE_NAME]: AvatarStorageConfig,
		}),
		baseUrl: defaultStorageBaseUrl(parsedEnv.NEXT_PUBLIC_API_URL),
		allowedOrigin: parsedEnv.CORS_ORIGIN,
		getUserId: async (context) =>
			(await auth.api.getSession({ headers: context.req.raw.headers }))?.user
				.id ?? null,
	})
);

app.on(['POST', 'GET'], '/api/auth/*', (c) => auth.handler(c.req.raw));

app.use(
	'/api/v1/trpc/*',
	trpcServer({
		router: appRouter,
		createContext: (_opts, context) => {
			return createContext({ context });
		},
	})
);

app.get('/openapi.json', (context) =>
	context.json({
		...openapiDocument,
		servers: [
			{
				url: parsedEnv.NEXT_PUBLIC_API_URL,
				description: 'Configured API server',
			},
		],
	})
);

app.get('/', (c) => {
	return c.text('OK');
});

export default app;
