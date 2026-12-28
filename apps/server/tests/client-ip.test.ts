import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Hono } from 'hono';
import {
	createClientIpMiddleware,
	createTrustedProxyMatcher,
	resolveClientIp,
} from '../src/lib/client-ip';

describe('trusted proxies', () => {
	it('ignores forwarding headers unless the socket peer is trusted', () => {
		const trustNone = createTrustedProxyMatcher('');
		const trustProxy = createTrustedProxyMatcher(
			'10.0.0.0/8, 2001:db8:ffff::/48'
		);
		assert.equal(
			resolveClientIp('192.0.2.1', '198.51.100.1', trustNone),
			'192.0.2.1'
		);
		assert.equal(
			resolveClientIp('192.0.2.1', '198.51.100.1', trustProxy),
			'192.0.2.1'
		);
		assert.equal(
			resolveClientIp('10.0.0.1', undefined, trustProxy),
			'10.0.0.1'
		);
	});

	it('walks the chain from the trusted peer to the first untrusted address', () => {
		const trustProxy = createTrustedProxyMatcher(
			'10.0.0.0/8,2001:db8:ffff::/48'
		);
		assert.equal(
			resolveClientIp(
				'10.0.0.1',
				'203.0.113.1, 198.51.100.1, 10.1.1.1',
				trustProxy
			),
			'198.51.100.1'
		);
		assert.equal(
			resolveClientIp(
				'2001:db8:ffff::1',
				'192.0.2.1, 2001:db8:ffff::2',
				trustProxy
			),
			'192.0.2.1'
		);
		assert.equal(
			resolveClientIp('10.0.0.1', 'bad, 198.51.100.1', trustProxy),
			'198.51.100.1'
		);
		assert.equal(
			resolveClientIp('10.0.0.1', '198.51.100.1, bad', trustProxy),
			undefined
		);
		assert.equal(resolveClientIp('10.0.0.1', '', trustProxy), undefined);
		assert.equal(
			resolveClientIp(undefined, '198.51.100.1', trustProxy),
			undefined
		);
	});

	it('normalizes equivalent IPv6 and mapped IPv4 addresses', () => {
		const trustProxy = createTrustedProxyMatcher('192.0.2.0/24');
		assert.equal(
			resolveClientIp('::ffff:c000:201', '2001:0DB8:0:0:0:0:0:1', trustProxy),
			'2001:db8::1'
		);
		assert.equal(
			resolveClientIp('::ffff:192.0.2.1', '::ffff:198.51.100.1', trustProxy),
			'198.51.100.1'
		);
	});

	it('rejects invalid addresses and CIDRs at startup', () => {
		for (const config of [
			'invalid',
			'10.0.0.0/33',
			'::1/129',
			'::1/-1',
			'10.0.0.1,',
			'fe80::1%eth0',
		]) {
			assert.throws(
				() => createTrustedProxyMatcher(config),
				/Invalid trusted proxy/
			);
		}
	});

	it('supplies a sanitized client address and intact request to every route', async () => {
		const app = new Hono();
		app.use('*', createClientIpMiddleware('10.0.0.1'));
		app.post('*', async (context) =>
			context.json({
				clientIp: context.get('clientIp'),
				forwarded: context.req.header('x-forwarded-for'),
				realIp: context.req.header('x-real-ip'),
				cloudflareIp: context.req.header('cf-connecting-ip'),
				authorization: context.req.header('authorization'),
				body: await context.req.json(),
			})
		);
		for (const path of [
			'/api/auth/sign-in/email',
			'/api/v1/trpc/test',
			'/api/v1/frontend-errors',
		]) {
			const response = await app.request(
				path,
				{
					method: 'POST',
					headers: {
						'x-forwarded-for': '203.0.113.1, 198.51.100.1',
						'x-real-ip': '203.0.113.2',
						'cf-connecting-ip': '203.0.113.3',
						authorization: 'Bearer test',
						'content-type': 'application/json',
					},
					body: JSON.stringify({ value: 'test' }),
				},
				{ incoming: { socket: { remoteAddress: '10.0.0.1' } } }
			);
			assert.equal(response.status, 200);
			assert.deepEqual(await response.json(), {
				clientIp: '198.51.100.1',
				forwarded: '198.51.100.1',
				authorization: 'Bearer test',
				body: { value: 'test' },
			});
		}
		const direct = await app.request(
			'/api/auth/sign-in/email',
			{
				method: 'POST',
				headers: {
					'x-forwarded-for': '203.0.113.1',
					'x-real-ip': '203.0.113.2',
					'cf-connecting-ip': '203.0.113.3',
					'content-type': 'application/json',
				},
				body: '{}',
			},
			{ incoming: { socket: { remoteAddress: '192.0.2.1' } } }
		);
		assert.deepEqual(await direct.json(), {
			clientIp: '192.0.2.1',
			forwarded: '192.0.2.1',
			body: {},
		});
	});

	it('rejects invalid client addresses before downstream handlers', async () => {
		const app = new Hono();
		app.use('*', createClientIpMiddleware('10.0.0.1'));
		app.get('*', (context) => context.text('unexpected'));
		assert.equal(
			(
				await app.request(
					'/',
					{ headers: { 'x-forwarded-for': 'invalid' } },
					{ incoming: { socket: { remoteAddress: '10.0.0.1' } } }
				)
			).status,
			400
		);
		assert.equal(
			(await app.request('/', {}, { incoming: { socket: {} } })).status,
			503
		);
	});
});
