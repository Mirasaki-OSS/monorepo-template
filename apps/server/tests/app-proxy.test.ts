import assert from 'node:assert/strict';
import { test } from 'node:test';

test('applies client IP validation to all server routes', async () => {
	process.env.CORS_ORIGIN = 'http://localhost:3000';
	process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
	process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4000';
	process.env.BETTER_AUTH_SECRET = 'test-secret-with-at-least-32-characters';
	process.env.DATABASE_URL = 'postgresql://localhost/test';
	process.env.RESEND_API_KEY = 're_test';
	process.env.TRUSTED_PROXIES = '10.0.0.1';
	process.env.RATE_LIMIT_ENABLED = 'false';

	const { default: app } = await import('../src/app');
	const peer = { incoming: { socket: { remoteAddress: '10.0.0.1' } } };
	for (const [path, method] of [
		['/', 'GET'],
		['/openapi.json', 'GET'],
		['/api/auth/get-session', 'GET'],
		['/api/v1/trpc/healthCheck', 'GET'],
		['/api/v1/frontend-errors', 'POST'],
		['/api/v1/storage/avatars', 'POST'],
	] as const) {
		const response = await app.request(
			path,
			{ method, headers: { 'x-forwarded-for': 'invalid' } },
			peer
		);
		assert.equal(response.status, 400, path);
	}

	for (const path of [
		'/',
		'/openapi.json',
		'/api/auth/get-session',
		'/api/v1/trpc/healthCheck',
	]) {
		const response = await app.request(
			path,
			{ headers: { 'x-forwarded-for': '198.51.100.1' } },
			peer
		);
		assert.equal(response.status, 200, path);
	}

	const headers = {
		Origin: 'http://localhost:3000',
		'x-forwarded-for': '198.51.100.1',
	};

	const openapiResponse = await app.request('/openapi.json', { headers }, peer);
	assert.equal(openapiResponse.status, 200);
	const openapi = await openapiResponse.json();
	assert.equal(openapi.servers[0].url, 'http://localhost:4000');
	assert.ok(Object.hasOwn(openapi.paths, '/api/v1/frontend-errors'));

	const authSchemaResponse = await app.request(
		'/api/auth/open-api/generate-schema',
		{ headers },
		peer
	);
	assert.equal(authSchemaResponse.status, 200);
	const authSchema = await authSchemaResponse.json();
	assert.ok(Object.hasOwn(authSchema.paths, '/sign-in/email'));
	assert.ok(Object.hasOwn(authSchema.paths, '/sign-in/magic-link'));
	const authReference = await app.request(
		'/api/auth/reference',
		{ headers },
		peer
	);
	assert.equal(authReference.status, 404);

	const profile = await app.request(
		'/api/v1/storage/avatars',
		{ headers },
		peer
	);
	assert.equal(profile.status, 200);
	assert.deepEqual(await profile.json(), {
		allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
	});
	const preflight = await app.request(
		'/api/v1/storage/avatars',
		{
			method: 'OPTIONS',
			headers: { ...headers, 'Access-Control-Request-Method': 'DELETE' },
		},
		peer
	);
	assert.match(
		preflight.headers.get('access-control-allow-methods') ?? '',
		/DELETE/
	);
	const upload = await app.request(
		'/api/v1/storage/avatars',
		{
			method: 'POST',
			headers,
		},
		peer
	);
	assert.equal(upload.status, 401);
});
