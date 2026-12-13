import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { ObjectStorageVisibility } from '@md-oss/object-storage';
import {
	createObjectStorage,
	extendAvatarStorageConfig,
} from '@md-oss/object-storage/server';
import { Hono } from 'hono';
import { createObjectStorageRouter } from '../src/modules/object-storage';

const origin = 'https://web.example.com';
const baseUrl = 'https://api.example.com/api/v1/storage';
const directory = await mkdtemp(
	path.join(process.cwd(), 'object-storage-test-')
);
after(async () => rm(directory, { recursive: true, force: true }));
const profile = extendAvatarStorageConfig({
	resolvers: { directory: () => path.relative(process.cwd(), directory) },
});
const storage = createObjectStorage({ avatars: profile });
const app = new Hono();
app.route(
	'/api/v1/storage',
	createObjectStorageRouter({
		storage,
		baseUrl,
		allowedOrigin: origin,
		getUserId: async (context) => context.req.header('X-Test-User') ?? null,
	})
);
const png = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAE0lEQVQImWP4z8DwnwGM/zMwAAAf7gP9qS/A4gAAAABJRU5ErkJggg==',
	'base64'
);
const post = (
	body: Buffer,
	user = 'alice',
	source = origin,
	contentType = 'image/png'
) =>
	app.request('/api/v1/storage/avatars', {
		method: 'POST',
		headers: {
			Origin: source,
			'X-Test-User': user,
			'Content-Type': contentType,
		},
		body: new Uint8Array(body),
	});

describe('object storage controller', () => {
	it('exposes the configured upload types without exposing server profile internals', async () => {
		const response = await app.request('/api/v1/storage/avatars');
		assert.equal(response.status, 200);
		assert.deepEqual(await response.json(), {
			allowedMimeTypes: profile.allowedMimeTypes,
		});
		assert.equal(response.headers.get('cache-control'), 'no-store');
		assert.equal((await app.request('/api/v1/storage/missing')).status, 404);
		const customized = new Hono();
		customized.route(
			'/api/v1/storage',
			createObjectStorageRouter({
				storage: createObjectStorage({
					custom: { ...profile, allowedMimeTypes: ['image/png'] },
				}),
				baseUrl,
				allowedOrigin: origin,
				getUserId: async () => null,
			})
		);
		assert.deepEqual(
			await (await customized.request('/api/v1/storage/custom')).json(),
			{ allowedMimeTypes: ['image/png'] }
		);
	});

	it('authenticates writes, validates origin, size, and image content', async () => {
		assert.equal((await post(png, '')).status, 401);
		assert.equal(
			(await post(png, 'alice', 'https://evil.example')).status,
			403
		);
		assert.equal((await post(Buffer.alloc(profile.maxSize + 1))).status, 400);
		assert.equal((await post(Buffer.from('not an image'))).status, 400);
		const corruptPng = Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII=',
			'base64'
		);
		assert.equal((await post(corruptPng)).status, 400);
		assert.equal((await post(png, 'alice', origin, 'image/jpeg')).status, 400);
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new Uint8Array(profile.maxSize + 1));
				controller.close();
			},
		});
		const request = new Request(`${baseUrl}/avatars`, {
			method: 'POST',
			headers: {
				Origin: origin,
				'X-Test-User': 'alice',
				'Content-Type': 'image/png',
			},
			body: stream,
			duplex: 'half',
		} as RequestInit & { duplex: 'half' });
		assert.equal((await app.fetch(request)).status, 400);
	});

	it('serves distinct public uploads and only permits their owner to delete', async () => {
		const first = await post(png);
		assert.equal(first.status, 201);
		const { url } = (await first.json()) as { url: string };
		const second = await post(png);
		assert.equal(second.status, 201);
		const next = (await second.json()) as { url: string };
		assert.notEqual(url, next.url);
		const read = await app.request(url);
		assert.equal(read.status, 200);
		assert.equal(read.headers.get('content-type'), 'image/webp');
		assert.equal(read.headers.get('x-content-type-options'), 'nosniff');
		assert.equal(
			(
				await app.request(url, {
					method: 'DELETE',
					headers: { Origin: origin, 'X-Test-User': 'bob' },
				})
			).status,
			403
		);
		assert.equal(
			(
				await app.request(url, {
					method: 'DELETE',
					headers: { Origin: origin, 'X-Test-User': 'alice' },
				})
			).status,
			204
		);
		assert.equal((await app.request(url)).status, 404);
		assert.equal((await app.request(next.url)).status, 200);
	});

	it('restricts private reads to the authenticated owner', async () => {
		const privateApp = new Hono();
		privateApp.route(
			'/api/v1/storage',
			createObjectStorageRouter({
				storage: createObjectStorage({
					avatars: {
						...profile,
						defaultVisibility: ObjectStorageVisibility.PRIVATE,
					},
				}),
				baseUrl,
				allowedOrigin: origin,
				getUserId: async (context) => context.req.header('X-Test-User') ?? null,
			})
		);
		const response = await privateApp.request('/api/v1/storage/avatars', {
			method: 'POST',
			headers: {
				Origin: origin,
				'X-Test-User': 'alice',
				'Content-Type': 'image/png',
			},
			body: new Uint8Array(png),
		});
		const { url } = (await response.json()) as { url: string };
		assert.equal((await privateApp.request(url)).status, 403);
		assert.equal(
			(await privateApp.request(url, { headers: { 'X-Test-User': 'bob' } }))
				.status,
			403
		);
		assert.equal(
			(await privateApp.request(url, { headers: { 'X-Test-User': 'alice' } }))
				.status,
			200
		);
	});

	it('rejects filesystem escapes and symlink targets', async () => {
		const bad = createObjectStorage({
			avatars: extendAvatarStorageConfig({
				resolvers: { directory: () => '../../escape' },
			}),
		});
		await assert.rejects(
			bad.read('avatars', 'alice'),
			/inside the working directory/
		);
		const external = path.join(directory, 'external');
		await writeFile(external, 'secret');
		const link = path.join(directory, 'alice.webp');
		await symlink(external, link);
		await assert.rejects(storage.read('avatars', 'alice'));
		assert.equal(await readFile(external, 'utf8'), 'secret');
		const linkDirectory = path.join(directory, 'directory-link');
		await symlink(directory, linkDirectory);
		const symlinked = createObjectStorage({
			avatars: extendAvatarStorageConfig({
				resolvers: {
					directory: () =>
						path.relative(process.cwd(), path.join(linkDirectory, 'new')),
				},
			}),
		});
		await assert.rejects(
			symlinked.save('avatars', 'alice', png, 'image/png'),
			/symbolic links/
		);
	});

	it('propagates custom processing failures instead of treating them as invalid input', async () => {
		const failure = new Error('processor unavailable');
		const custom = createObjectStorage({
			avatars: {
				...profile,
				process: async () => {
					throw failure;
				},
			},
		});
		await assert.rejects(
			custom.save('avatars', 'alice', png, 'image/png'),
			(error) => error === failure
		);
	});
});
