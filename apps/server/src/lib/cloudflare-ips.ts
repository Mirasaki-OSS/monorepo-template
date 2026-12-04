/**
 * Fetches and caches Cloudflare IP ranges from the official Cloudflare IP list.
 * Cloudflare recommends refreshing these at least every 24 hours.
 * @see https://www.cloudflare.com/ips/
 */

const CLOUDFLARE_IPS_URL = 'https://www.cloudflare.com/ips-v4';
const CLOUDFLARE_IPS_V6_URL = 'https://www.cloudflare.com/ips-v6';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface IpCache {
	ips: string[];
	fetchedAt: number;
}

let ipv4Cache: IpCache | undefined;
let ipv6Cache: IpCache | undefined;

async function fetchIpsFromUrl(url: string): Promise<string[]> {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(
			`Failed to fetch Cloudflare IPs from ${url}: ${response.statusText}`
		);
	}

	const text = await response.text();
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
}

async function getCachedOrFetchIps(
	url: string,
	cacheRef: { current?: IpCache }
): Promise<string[]> {
	const now = Date.now();

	if (cacheRef.current && now - cacheRef.current.fetchedAt < CACHE_TTL_MS) {
		return cacheRef.current.ips;
	}

	const ips = await fetchIpsFromUrl(url);
	cacheRef.current = { ips, fetchedAt: now };
	return ips;
}

export async function getCloudflareIps(): Promise<string[]> {
	const cacheRefIpv4 = { current: ipv4Cache };
	const cacheRefIpv6 = { current: ipv6Cache };

	const [ipv4s, ipv6s] = await Promise.all([
		getCachedOrFetchIps(CLOUDFLARE_IPS_URL, cacheRefIpv4),
		getCachedOrFetchIps(CLOUDFLARE_IPS_V6_URL, cacheRefIpv6),
	]);

	ipv4Cache = cacheRefIpv4.current;
	ipv6Cache = cacheRefIpv6.current;

	return [...ipv4s, ...ipv6s];
}

export async function getCloudflareIpsWithFallback(
	fallback: string[]
): Promise<string[]> {
	try {
		return await getCloudflareIps();
	} catch (error) {
		console.warn(
			'Failed to fetch Cloudflare IPs; using fallback list:',
			error instanceof Error ? error.message : error
		);
		return fallback;
	}
}

/**
 * Resets the cache for testing purposes.
 */
export function resetIpCache(): void {
	ipv4Cache = undefined;
	ipv6Cache = undefined;
}
