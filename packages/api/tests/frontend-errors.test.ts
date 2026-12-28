import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Hono } from 'hono';
import { createFrontendErrorReportRouter } from '../src/modules/frontend-errors';

const origin = 'https://web.example.com';
const path = '/api/v1/frontend-errors';

function createApp(result: 'allowed' | 'limited' | 'unavailable' = 'allowed') {
	const app = new Hono();
	app.route(
		path,
		createFrontendErrorReportRouter({
			allowedOrigin: origin,
			checkRateLimit: async () => result,
		})
	);
	return app;
}

function request(body: string, headers: Record<string, string> = {}) {
	return {
		method: 'POST',
		headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
		body,
	};
}

describe('frontend error reporting', () => {
	it('accepts a bounded report at the mounted endpoint', async () => {
		const response = await createApp().request(
			path,
			request(
				JSON.stringify({
					name: 'Error',
					message: 'Rendering failed',
					stack: 'Error: Rendering failed',
					digest: '123',
				})
			)
		);
		assert.equal(response.status, 204);
		assert.equal(response.headers.get('cache-control'), 'no-store');
	});

	it('rejects untrusted origins, unsupported content, malformed and oversized reports', async () => {
		const app = createApp();
		assert.equal(
			(
				await app.request(
					path,
					request('{}', { Origin: 'https://evil.example' })
				)
			).status,
			403
		);
		assert.equal(
			(await app.request(path, request('{}', { 'Content-Type': 'text/plain' })))
				.status,
			415
		);
		assert.equal((await app.request(path, request('{'))).status, 400);
		assert.equal(
			(
				await app.request(
					path,
					request(JSON.stringify({ name: 'Error', message: '', extra: true }))
				)
			).status,
			400
		);
		assert.equal(
			(
				await app.request(
					path,
					request(JSON.stringify({ name: 'Error', message: 'x'.repeat(2049) }))
				)
			).status,
			400
		);
		assert.equal(
			(await app.request(path, request('x'.repeat(65_537)))).status,
			413
		);
	});

	it('fails closed when the limiter rejects or is unavailable', async () => {
		const limited = await createApp('limited').request(path, request('{}'));
		assert.equal(limited.status, 429);
		assert.equal(limited.headers.get('retry-after'), '60');
		assert.equal(
			(await createApp('unavailable').request(path, request('{}'))).status,
			503
		);
	});
});
