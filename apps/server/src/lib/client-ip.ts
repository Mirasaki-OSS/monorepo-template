import { BlockList, isIP } from 'node:net';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { MiddlewareHandler } from 'hono';

declare module 'hono' {
	interface ContextVariableMap {
		clientIp: string;
	}
}

function normalizeIp(address: string): string | undefined {
	const family = isIP(address);
	if (family === 4) return address;
	if (family !== 6 || address.includes('%')) return undefined;

	const normalized = new URL(`http://[${address}]/`).hostname.slice(1, -1);
	const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(normalized);
	if (mapped?.[1] !== undefined && mapped[2] !== undefined) {
		const high = Number.parseInt(mapped[1], 16);
		const low = Number.parseInt(mapped[2], 16);
		return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
	}
	return normalized;
}

export function createTrustedProxyMatcher(config: string) {
	const proxies = new BlockList();
	if (config.trim() !== '') {
		for (const entry of config.split(',')) {
			const [address = '', prefix, ...extra] = entry.trim().split('/');
			const family = isIP(address);
			const type = family === 4 ? 'ipv4' : 'ipv6';
			if (
				!normalizeIp(address) ||
				extra.length > 0 ||
				(prefix !== undefined &&
					(!/^(0|[1-9]\d*)$/.test(prefix) ||
						Number(prefix) > (family === 4 ? 32 : 128)))
			) {
				throw new Error(
					`Invalid trusted proxy address or CIDR: ${entry.trim()}`
				);
			}
			if (prefix === undefined) proxies.addAddress(address, type);
			else proxies.addSubnet(address, Number(prefix), type);
		}
	}

	return (address: string) => {
		const normalized = normalizeIp(address);
		if (!normalized) return false;
		return proxies.check(normalized, isIP(normalized) === 4 ? 'ipv4' : 'ipv6');
	};
}

export function resolveClientIp(
	peer: string | undefined,
	forwardedFor: string | undefined,
	isTrustedProxy: (address: string) => boolean
): string | undefined {
	let current = peer ? normalizeIp(peer) : undefined;
	if (!current || !isTrustedProxy(current) || forwardedFor === undefined) {
		return current;
	}

	const chain = forwardedFor.split(',');
	for (let index = chain.length - 1; index >= 0; index--) {
		if (!isTrustedProxy(current)) break;
		const hop = chain[index];
		if (hop === undefined) return undefined;
		current = normalizeIp(hop.trim());
		if (!current) return undefined;
	}
	return current;
}

export function createClientIpMiddleware(
	trustedProxies: string
): MiddlewareHandler {
	const isTrustedProxy = createTrustedProxyMatcher(trustedProxies);

	return async (context, next) => {
		const peer = getConnInfo(context).remote.address;
		const clientIp = resolveClientIp(
			peer,
			context.req.header('x-forwarded-for'),
			isTrustedProxy
		);
		if (!clientIp) {
			return context.json(
				{ error: 'Unable to determine client address' },
				peer ? 400 : 503
			);
		}

		const headers = new Headers(context.req.raw.headers);
		headers.set('x-forwarded-for', clientIp);
		headers.delete('x-real-ip');
		headers.delete('cf-connecting-ip');
		headers.delete('cf_clearance');
		context.req.raw = new Request(context.req.raw, { headers });
		context.set('clientIp', clientIp);
		return next();
	};
}
