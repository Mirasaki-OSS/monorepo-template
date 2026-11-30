import { ByteMagic, TimeMagic } from '@md-oss/common/constants';
import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod/v4';
import { frontendErrorReportLogger } from '../loggers';

const reportSchema = z.strictObject({
	name: z.string().min(1).max(128),
	message: z.string().max(2048),
	stack: z.string().max(8192).optional(),
	digest: z.string().max(256).optional(),
});

type RateLimitResult = 'allowed' | 'limited' | 'unavailable';

export function createFrontendErrorReportRouter({
	allowedOrigin,
	checkRateLimit,
}: {
	allowedOrigin: string;
	checkRateLimit: (context: Context) => Promise<RateLimitResult>;
}) {
	const router = new Hono();
	let nextLimiterWarningAt = 0;

	router.post(
		'/',
		async (context, next) => {
			context.header('Cache-Control', 'no-store');
			if (context.req.header('Origin') !== allowedOrigin) {
				return context.json({ error: 'Forbidden' }, 403);
			}
			const limit = await checkRateLimit(context);
			if (limit === 'limited') {
				context.header('Retry-After', '60');
				return context.json({ error: 'Too many requests' }, 429);
			}
			if (limit === 'unavailable') {
				if (Date.now() >= nextLimiterWarningAt) {
					nextLimiterWarningAt = Date.now() + TimeMagic.MILLISECONDS_PER_MINUTE;
					frontendErrorReportLogger.warn(
						'Frontend error reporting rate limiter unavailable'
					);
				}
				return context.json({ error: 'Reporting unavailable' }, 503);
			}
			if (
				!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
					context.req.header('Content-Type') ?? ''
				)
			) {
				return context.json({ error: 'Expected JSON' }, 415);
			}
			return next();
		},
		bodyLimit({
			maxSize: 64 * ByteMagic.KILOBYTE,
			onError: (context) => context.json({ error: 'Payload too large' }, 413),
		}),
		async (context) => {
			let input: unknown;
			try {
				input = await context.req.json();
			} catch (error) {
				if (!(error instanceof SyntaxError)) throw error;
				return context.json({ error: 'Invalid JSON' }, 400);
			}
			const report = reportSchema.safeParse(input);
			if (!report.success) {
				return context.json({ error: 'Invalid report' }, 400);
			}
			frontendErrorReportLogger.error('Frontend error reported', {
				frontendError: report.data,
			});
			return context.body(null, 204);
		}
	);
	return router;
}
