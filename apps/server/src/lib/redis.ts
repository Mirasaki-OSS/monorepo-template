import { getRedisClient, initializeRedis } from '@md-oss/cache';

let redisInitPromise: Promise<void> | null = null;

export const ensureRedisInitialized = async (): Promise<boolean> => {
	if (!redisInitPromise) {
		redisInitPromise = initializeRedis().catch(() => undefined);
	}

	await redisInitPromise;

	try {
		getRedisClient();
		return true;
	} catch {
		return false;
	}
};
