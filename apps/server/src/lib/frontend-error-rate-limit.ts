import { createHash } from 'node:crypto';
import { getRedisClient } from '@md-oss/cache';
import { TimeMagic } from '@md-oss/common';
import type { Context } from 'hono';
import { ensureRedisInitialized } from './redis';

const FRONTEND_ERROR_REPORTING_INTERNAL_VERSION = 1;

const script = `
local global = tonumber(redis.call('GET', KEYS[1]) or '0')
if global >= 120 then return 0 end
local client = redis.call('INCR', KEYS[2])
if client == 1 then redis.call('EXPIRE', KEYS[2], 60) end
if client > 10 then return 0 end
global = redis.call('INCR', KEYS[1])
if global == 1 then redis.call('EXPIRE', KEYS[1], 60) end
return 1
`;

export type FrontendErrorRateLimitResult =
	| 'allowed'
	| 'limited'
	| 'unavailable';

export async function checkFrontendErrorRateLimit(
	context: Context
): Promise<FrontendErrorRateLimitResult> {
	const address = context.get('clientIp');
	if (!address) return 'unavailable';

	let timeout: ReturnType<typeof setTimeout> | undefined;
	const available = await Promise.race([
		ensureRedisInitialized(),
		new Promise<false>((resolve) => {
			timeout = setTimeout(
				() => resolve(false),
				TimeMagic.MILLISECONDS_PER_SECOND
			);
		}),
	]).finally(() => clearTimeout(timeout));
	if (!available) return 'unavailable';

	const clientKey = createHash('sha256').update(address).digest('hex');
	try {
		const result = await getRedisClient()
			.withAbortSignal(AbortSignal.timeout(TimeMagic.MILLISECONDS_PER_SECOND))
			.eval(script, {
				keys: [
					`frontend-error:v${FRONTEND_ERROR_REPORTING_INTERNAL_VERSION}:global`,
					`frontend-error:v${FRONTEND_ERROR_REPORTING_INTERNAL_VERSION}:ip:${clientKey}`,
				],
				arguments: [],
			});
		if (result === 1) return 'allowed';
		if (result === 0) return 'limited';
		return 'unavailable';
	} catch {
		return 'unavailable';
	}
}
