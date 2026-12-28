import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { Hono } from 'hono';

const hasRedis = spawnSync('redis-server', ['--version']).status === 0;

test('limits real Redis requests by trusted client address and shared global quota', {
	skip: hasRedis ? false : 'redis-server is not installed',
}, async () => {
	const socket = createServer();
	socket.listen(0, '127.0.0.1');
	await once(socket, 'listening');
	const address = socket.address();
	assert.ok(address && typeof address !== 'string');
	const port = address.port;
	await new Promise<void>((resolve, reject) =>
		socket.close((error) => (error ? reject(error) : resolve()))
	);

	const redis = spawn('redis-server', [
		'--bind',
		'127.0.0.1',
		'--port',
		String(port),
		'--save',
		'',
		'--appendonly',
		'no',
	]);
	let redisOutput = '';
	redis.stdout.on('data', (data) => {
		redisOutput += data.toString();
	});
	redis.stderr.on('data', (data) => {
		redisOutput += data.toString();
	});
	try {
		await Promise.race([
			new Promise<void>((resolve, reject) => {
				redis.stdout.on('data', () => {
					if (redisOutput.includes('Ready to accept connections')) resolve();
				});
				redis.once('exit', () => reject(new Error(redisOutput)));
			}),
			new Promise<never>((_, reject) => {
				setTimeout(
					() => reject(new Error('Redis startup timed out')),
					5000
				).unref();
			}),
		]);

		process.env.REDIS_URL = `redis://127.0.0.1:${port}`;
		process.env.CORS_ORIGIN = 'http://localhost:3000';
		process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
		process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4000';
		process.env.BETTER_AUTH_SECRET = 'test-secret-with-at-least-32-characters';
		process.env.DATABASE_URL = 'postgresql://localhost/test';
		process.env.TRUSTED_PROXIES = '10.0.0.0/8';
		process.env.RATE_LIMIT_GLOBAL_MAX = '2';
		process.env.RATE_LIMIT_ENABLED = 'true';
		const { checkFrontendErrorRateLimit } = await import(
			'../src/lib/frontend-error-rate-limit'
		);
		const { getRedisClient } = await import('@md-oss/cache');
		const { createClientIpMiddleware } = await import('../src/lib/client-ip');
		const { dynamicRateLimitMiddleware } = await import(
			'../src/lib/rate-limit'
		);
		const app = new Hono();
		app.use('*', createClientIpMiddleware(process.env.TRUSTED_PROXIES));
		app.use('/general', dynamicRateLimitMiddleware);
		app.post('/', async (context) =>
			context.text(await checkFrontendErrorRateLimit(context))
		);
		app.post('/general', (context) => context.text('ok'));
		const request = async (peer: string, forwarded: string) => {
			const response = await app.request(
				'/',
				{ method: 'POST', headers: { 'x-forwarded-for': forwarded } },
				{ incoming: { socket: { remoteAddress: peer } } }
			);
			return response.text();
		};

		let redisClosed = false;
		try {
			const generalRequest = (peer: string, forwarded: string) =>
				app.request(
					'/general',
					{ method: 'POST', headers: { 'x-forwarded-for': forwarded } },
					{ incoming: { socket: { remoteAddress: peer } } }
				);
			assert.equal(
				(await generalRequest('10.0.0.1', '203.0.113.1, 198.51.100.9')).status,
				200
			);
			assert.equal(
				(await generalRequest('10.0.0.1', '203.0.113.2, 198.51.100.9')).status,
				200
			);
			assert.equal(
				(await generalRequest('10.0.0.1', '203.0.113.3, 198.51.100.9')).status,
				429
			);
			assert.equal(
				(await generalRequest('10.0.0.1', '198.51.100.10')).status,
				200
			);
			assert.equal(
				(await generalRequest('192.0.2.9', '203.0.113.1')).status,
				200
			);
			assert.equal(
				(await generalRequest('192.0.2.9', '203.0.113.2')).status,
				200
			);
			assert.equal(
				(await generalRequest('192.0.2.9', '203.0.113.3')).status,
				429
			);
			const samePeer = await Promise.all(
				Array.from({ length: 15 }, (_, i) =>
					request('192.0.2.1', `198.51.100.${i}`)
				)
			);
			assert.equal(
				samePeer.filter((result) => result === 'allowed').length,
				10
			);
			assert.equal(samePeer.filter((result) => result === 'limited').length, 5);

			const otherPeers = await Promise.all(
				Array.from({ length: 111 }, (_, i) =>
					request(`2001:db8::${i.toString(16)}`, '198.51.100.1')
				)
			);
			assert.equal(
				otherPeers.filter((result) => result === 'allowed').length,
				110
			);
			assert.equal(
				otherPeers.filter((result) => result === 'limited').length,
				1
			);
			await getRedisClient().del('frontend-error:v1:global');
			const proxied = await Promise.all(
				Array.from({ length: 10 }, (_, i) =>
					request('10.0.0.1', `203.0.113.${i}, 198.51.100.1, 10.1.1.1`)
				)
			);
			assert.ok(proxied.every((result) => result === 'allowed'));
			assert.equal(
				await request('10.0.0.1', '203.0.113.99, 198.51.100.1, 10.1.1.1'),
				'limited'
			);
			assert.equal(
				await request('10.0.0.1', '198.51.100.2, 10.1.1.1'),
				'allowed'
			);
			const ipv6 = await Promise.all(
				Array.from({ length: 10 }, () =>
					request('10.0.0.1', '2001:0db8:abcd:0:0:0:0:1')
				)
			);
			assert.ok(ipv6.every((result) => result === 'allowed'));
			assert.equal(await request('10.0.0.1', '2001:db8:abcd::1'), 'limited');
			const mappedIpv4 = await Promise.all(
				Array.from({ length: 10 }, () =>
					request('10.0.0.1', '::ffff:192.0.2.200')
				)
			);
			assert.ok(mappedIpv4.every((result) => result === 'allowed'));
			assert.equal(await request('10.0.0.1', '192.0.2.200'), 'limited');
			assert.equal(
				await request('10.0.0.1', '198.51.100.3, invalid'),
				'{"error":"Unable to determine client address"}'
			);
			await getRedisClient().close();
			redisClosed = true;
			assert.equal(await request('192.0.2.2', '198.51.100.1'), 'unavailable');
		} finally {
			if (!redisClosed) await getRedisClient().close();
		}
	} finally {
		if (redis.exitCode === null) {
			redis.kill('SIGTERM');
			await once(redis, 'exit');
		}
	}
});
