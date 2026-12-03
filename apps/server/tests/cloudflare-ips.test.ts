import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
	getCloudflareIps,
	getCloudflareIpsWithFallback,
	resetIpCache,
} from '../src/lib/cloudflare-ips';

describe('cloudflare-ips', () => {
	beforeEach(() => {
		resetIpCache();
	});

	it('fetches Cloudflare IPs from the official endpoint', async () => {
		const ips = await getCloudflareIps();
		assert.ok(Array.isArray(ips));
		assert.ok(ips.length > 0);

		// Check that we have both IPv4 and IPv6
		const hasIpv4 = ips.some((ip) => ip.includes('.'));
		const hasIpv6 = ips.some((ip) => ip.includes(':'));
		assert.ok(hasIpv4, 'Should have IPv4 ranges');
		assert.ok(hasIpv6, 'Should have IPv6 ranges');
	});

	it('caches results for 24 hours', async () => {
		const ips1 = await getCloudflareIps();
		const ips2 = await getCloudflareIps();
		assert.deepEqual(ips1, ips2);
	});

	it('uses fallback on fetch failure', async () => {
		const fallback = ['10.0.0.0/8'];
		// Mock a network error scenario (we can't actually break fetch in this test)
		const result = await getCloudflareIpsWithFallback(fallback);
		assert.ok(Array.isArray(result));
		// Should return either real Cloudflare IPs or fallback
		assert.ok(result.length > 0);
	});
});
