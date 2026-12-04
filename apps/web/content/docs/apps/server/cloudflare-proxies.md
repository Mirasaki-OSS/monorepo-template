---

title: "Auto-fetching Cloudflare Proxies"
description: "The app now supports automatically fetching and maintaining Cloudflare IP ranges using the special allow:cloudflare:1 directive in the TRUSTED_PROXIES environment variable. This eliminates the need to manually manage Cloudflare's IP list, which Cloudflare recommends refreshing every 24 hours."
renderInlineTOC: false
---

## Overview

## Configuration

### Simple Cloudflare Setup

For Cloudflare proxy support, set:

```bash
TRUSTED_PROXIES="allow:cloudflare:1"
```

The app will:

1. Fetch Cloudflare's official IP list from https://www.cloudflare.com/ips/ at startup
2. Cache the results for 24 hours (following Cloudflare's recommendation)
3. Automatically use the cached list for subsequent requests
4. Fall back to a sensible default list if fetching fails

### Combined with Other Proxies

You can combine Cloudflare auto-fetch with manual IP entries:

```bash
# Cloudflare + internal VPC
TRUSTED_PROXIES="allow:cloudflare:1,10.0.0.0/8"

# Cloudflare + load balancer + internal network
TRUSTED_PROXIES="allow:cloudflare:1,203.0.113.0/24,2001:db8::/32"
```

## How It Works

### IP Fetching & Caching

- When the app starts (or when middleware is first used), it schedules a fetch of Cloudflare's public IP ranges
- Both IPv4 and IPv6 ranges are fetched
- Results are cached in memory for 24 hours
- Subsequent expansion requests use the cache until it expires
- Each service instance maintains its own cache (independent updates)

### Fallback IPs

If the fetch fails (network error, invalid response, etc.), the app uses a fallback list including Cloudflare's major IP ranges:

```
173.245.48.0/20, 103.21.244.0/22, 103.22.200.0/22, ...
(and IPv6 equivalents)
```

This ensures the app starts even if Cloudflare's endpoint is temporarily unavailable, though you should monitor logs for persistent failures.

### Client IP Resolution

After expansion, the `allow:cloudflare:1` directive is replaced with the actual IP/CIDR list, and the standard client IP resolution applies:

1. Socket peer (Hono connection source) is checked against trusted list
2. If trusted and `X-Forwarded-For` header present, walk from right-to-left
3. Stop at the first untrusted IP in the chain
4. Return that IP as the client address

## Deployment Scenarios

### Docker Compose with Cloudflare

```yaml
services:
  api:
    environment:
      TRUSTED_PROXIES: "allow:cloudflare:1"
```

### Kubernetes with Cloudflare

```yaml
env:
  - name: TRUSTED_PROXIES
    value: "allow:cloudflare:1"
```

### Direct Deployment (systemd, etc.)

```bash
export TRUSTED_PROXIES="allow:cloudflare:1"
npm start
```

### Behind Cloudflare + Internal Reverse Proxy

```bash
TRUSTED_PROXIES="allow:cloudflare:1,192.168.1.100/32"
```

## Security Considerations

> ⚠️ **Critical**: Only trust IPs you control exclusively.

- Ensure your server **cannot be reached** through a trusted Cloudflare IP without routing through Cloudflare (no direct DNS, no exposed management ports)
- In Docker Compose, don't expose the service port directly on the host
- Cloudflare terminates TLS; requests to your app arrive on HTTP (configure HTTPS at the edge only)
- Monitor for unexpected client IPs in logs (potential misconfiguration or DNS leak)
- Use Cloudflare's rate limiting and bot protection features at the edge for defense in depth

## Monitoring

The app logs information during proxy configuration expansion:

- **Success**: Cloudflare IPs fetched and cached (no log unless verbose logging enabled)
- **Fallback**: Logs a warning if fetching fails; lists the fallback range used
- **Invalid config**: Errors at startup with detailed messages about syntax errors

Check application logs to verify:

```bash
# Should see these patterns:
# 1. App starting with expanded proxies
# 2. First request handled with correct client IP
# 3. No "Failed to fetch Cloudflare IPs" warnings (unless network issues)
```

## Configuration Examples

### Production + Cloudflare

```bash
NODE_ENV=production
TRUSTED_PROXIES="allow:cloudflare:1"
CORS_ORIGIN="https://your-domain.com"
```

### Staging + Multiple Proxies

```bash
NODE_ENV=production
TRUSTED_PROXIES="allow:cloudflare:1,10.0.0.0/8,2001:db8::/32"
```

### Local Dev + No Proxies

```bash
NODE_ENV=development
TRUSTED_PROXIES=""  # Trust no proxies; use socket peer
```

## Troubleshooting

### "Failed to fetch Cloudflare IPs; using fallback list"

**Cause**: Network connection issue or Cloudflare endpoint unreachable
**Action**: Check network connectivity; app will continue with fallback
**Long-term**: Consider running app with explicit retry or manual IP list if this persists

### Rate limits appear wrong or clients share limits

**Cause**: `TRUSTED_PROXIES` empty or not configured
**Action**: Verify `TRUSTED_PROXIES="allow:cloudflare:1"` is set
**Check**: Compare client IPs in logs—should see real user IPs, not Cloudflare's IPs

### Invalid CIDR errors at startup

**Cause**: Typo in manual IP entries or malformed config
**Action**: Ensure manual entries are valid IPv4/IPv6 addresses or CIDRs (e.g., `10.0.0.0/8`)
**Example**: `allow:cloudflare:1,10.0.0.0/8` ✓ | `allow:cloudflare:1,invalid` ✗

## Implementation Details

For developers:

- Fetching happens in `src/lib/cloudflare-ips.ts`
- Config expansion in `src/lib/client-ip.ts` via `expandTrustedProxiesConfig()`
- App initialization: `src/app.ts` calls expansion before middleware setup
- Tests: `tests/cloudflare-ips.test.ts` and `tests/expand-proxies-config.test.ts`

The expansion is not statically compiled; it's done at runtime, allowing for cache refreshes across service restarts.
