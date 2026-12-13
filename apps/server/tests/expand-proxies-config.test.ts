import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
	createTrustedProxyMatcher,
	expandTrustedProxiesConfig,
} from '../src/lib/client-ip';
import { resetIpCache } from '../src/lib/cloudflare-ips';

describe('trusted proxies config expansion', () => {
	beforeEach(() => {
		resetIpCache();
	});

	it('expands allow:cloudflare:1 directive', async () => {
		const expanded = await expandTrustedProxiesConfig('allow:cloudflare:1');
		assert.ok(expanded.length > 0);
		assert.ok(!expanded.includes('allow:cloudflare:1'));
		// Should have multiple IPs (both v4 and v6)
		const parts = expanded.split(',');
		assert.ok(parts.length > 5);
	});

	it('preserves regular IP entries', async () => {
		const expanded = await expandTrustedProxiesConfig(
			'10.0.0.0/8,192.168.0.0/16'
		);
		assert.ok(expanded.includes('10.0.0.0/8'));
		assert.ok(expanded.includes('192.168.0.0/16'));
	});

	it('combines directive and regular entries', async () => {
		const expanded = await expandTrustedProxiesConfig(
			'allow:cloudflare:1,10.0.0.0/8'
		);
		assert.ok(expanded.includes('10.0.0.0/8'));
		assert.ok(expanded.length > '10.0.0.0/8'.length);
	});

	it('handles empty config', async () => {
		const expanded = await expandTrustedProxiesConfig('');
		assert.strictEqual(expanded, '');
	});

	it('ignores empty entries', async () => {
		const expanded = await expandTrustedProxiesConfig(
			'10.0.0.0/8,,192.168.0.0/16'
		);
		assert.ok(expanded.includes('10.0.0.0/8'));
		assert.ok(expanded.includes('192.168.0.0/16'));
		assert.ok(!expanded.includes(',,'));
	});

	it('expanded config works with matcher', async () => {
		const expanded = await expandTrustedProxiesConfig('allow:cloudflare:1');
		const matcher = createTrustedProxyMatcher(expanded);

		// Should recognize Cloudflare IPs as trusted
		assert.ok(matcher('173.245.48.1'));
		assert.ok(matcher('103.21.244.1'));

		// Should not recognize random IPs
		assert.ok(!matcher('192.0.2.1'));
		assert.ok(!matcher('198.51.100.1'));
	});
});
