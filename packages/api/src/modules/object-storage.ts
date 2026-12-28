import { randomUUID } from 'node:crypto';
import {
	isStorageObjectKey,
	isStorageOwnerId,
	ObjectStorageVisibility,
	parseStorageBaseUrl,
} from '@md-oss/object-storage';
import {
	type createObjectStorage,
	ObjectStorageInputError,
} from '@md-oss/object-storage/server';
import { type Context, Hono } from 'hono';

type Storage = ReturnType<typeof createObjectStorage>;

async function readBoundedBody(
	request: Request,
	limit: number
): Promise<Buffer> {
	const reader = request.body?.getReader();
	if (!reader) throw new ObjectStorageInputError('Missing file');
	const chunks: Uint8Array[] = [];
	let size = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel();
			throw new ObjectStorageInputError('File exceeds size limit');
		}
		chunks.push(value);
	}
	return Buffer.concat(chunks, size);
}

export function createObjectStorageRouter({
	storage,
	baseUrl,
	allowedOrigin,
	getUserId,
}: {
	storage: Storage;
	baseUrl: string;
	allowedOrigin: string;
	getUserId: (context: Context) => Promise<string | null>;
}) {
	const router = new Hono();
	const base = parseStorageBaseUrl(baseUrl);

	router.onError((error, context) => {
		if (error instanceof ObjectStorageInputError)
			return context.json({ error: error.message }, 400);
		if ('code' in error && error.code === 'ENOENT')
			return context.json({ error: 'Object not found' }, 404);
		console.error('Object storage request failed', error);
		return context.json({ error: 'Object storage unavailable' }, 500);
	});

	router.get('/:profile', (context) => {
		const profile = context.req.param('profile');
		const config = Object.hasOwn(storage.profiles, profile)
			? storage.profiles[profile]
			: undefined;
		if (!config) return context.json({ error: 'Profile not found' }, 404);
		context.header('Cache-Control', 'no-store');
		return context.json({ allowedMimeTypes: config.allowedMimeTypes });
	});

	router.get('/:profile/:owner/:key', async (context) => {
		const { profile, owner, key } = context.req.param();
		if (!isStorageOwnerId(owner) || !isStorageObjectKey(key)) {
			return context.json({ error: 'Invalid object identifier' }, 400);
		}
		const config = Object.hasOwn(storage.profiles, profile)
			? storage.profiles[profile]
			: undefined;
		if (!config) return context.json({ error: 'Profile not found' }, 404);
		if (
			config.defaultVisibility !== ObjectStorageVisibility.PUBLIC &&
			(await getUserId(context)) !== owner
		) {
			return context.json({ error: 'Forbidden' }, 403);
		}
		const { buffer, contentType } = await storage.read(
			profile,
			`${owner}_${key}`
		);
		context.header('Content-Type', contentType);
		context.header('X-Content-Type-Options', 'nosniff');
		context.header('Cache-Control', 'no-store');
		return context.body(new Uint8Array(buffer));
	});

	router.delete('/:profile/:owner/:key', async (context) => {
		if (context.req.header('Origin') !== allowedOrigin)
			return context.json({ error: 'Forbidden' }, 403);
		const id = await getUserId(context);
		if (!id) return context.json({ error: 'Authentication required' }, 401);
		const { profile, owner, key } = context.req.param();
		if (!owner || !key || id !== owner)
			return context.json({ error: 'Forbidden' }, 403);
		if (!isStorageOwnerId(owner) || !isStorageObjectKey(key)) {
			return context.json({ error: 'Invalid object identifier' }, 400);
		}
		await storage.delete(profile, `${owner}_${key}`);
		return context.body(null, 204);
	});

	router.post('/:profile', async (context) => {
		if (context.req.header('Origin') !== allowedOrigin)
			return context.json({ error: 'Forbidden' }, 403);
		const id = await getUserId(context);
		if (!id) return context.json({ error: 'Authentication required' }, 401);
		if (!isStorageOwnerId(id))
			throw new Error('Invalid authenticated user identifier');
		const profile = context.req.param('profile');
		const config = Object.hasOwn(storage.profiles, profile)
			? storage.profiles[profile]
			: undefined;
		if (!config) return context.json({ error: 'Profile not found' }, 404);
		const contentType = context.req.header('Content-Type')?.toLowerCase() ?? '';
		const buffer = await readBoundedBody(context.req.raw, config.maxSize);
		const key = randomUUID();
		await storage.save(profile, `${id}_${key}`, buffer, contentType);
		const url = `${base.href.replace(/\/$/, '')}/${encodeURIComponent(profile)}/${encodeURIComponent(id)}/${key}`;
		return context.json({ url }, 201);
	});

	return router;
}
