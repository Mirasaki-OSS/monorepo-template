import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

const originalFetch = globalThis.fetch;
const originalConsoleError = console.error;
const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;
const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

let reportFrontendError: typeof import('../src/lib/client/report-error').reportFrontendError;

before(async () => {
  process.env.NEXT_PUBLIC_API_URL = 'https://api.example.com/';
  process.env.NEXT_PUBLIC_APP_URL = 'https://web.example.com';
  ({ reportFrontendError } = await import('../src/lib/client/report-error'));
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  console.error = originalConsoleError;
});

after(() => {
  if (originalApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
  if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
});

describe('frontend error reporter', () => {
  it('sends bounded fields without credentials and deduplicates the same error', async () => {
    const calls: Parameters<typeof fetch>[] = [];
    globalThis.fetch = async (...args) => {
      calls.push(args);
      return new Response(null, { status: 204 });
    };
    const error = Object.assign(new Error('x'.repeat(3000)), {
      digest: 'digest',
    });
    error.stack = 's'.repeat(9000);

    await reportFrontendError(error);
    await reportFrontendError(error);

    assert.equal(calls.length, 1);
    const [url, options] = calls[0];
    assert.equal(url, 'https://api.example.com/api/v1/frontend-errors');
    assert.ok(options);
    assert.equal(options.credentials, 'omit');
    assert.ok(typeof options.body === 'string');
    const body: unknown = JSON.parse(options.body);
    assert.deepEqual(body, {
      name: 'Error',
      message: 'x'.repeat(2048),
      stack: 's'.repeat(8192),
      digest: 'digest',
    });
  });

  it('surfaces a reporting failure without retrying', async () => {
    const errors: unknown[][] = [];
    console.error = (...args) => errors.push(args);
    globalThis.fetch = async () => new Response(null, { status: 503 });
    const error = new Error('failure');
    await reportFrontendError(error);
    await reportFrontendError(error);
    assert.deepEqual(errors, [['Frontend error reporting failed (HTTP 503)']]);
  });

  it('surfaces network failures', async () => {
    const errors: unknown[][] = [];
    console.error = (...args) => errors.push(args);
    const networkError = new Error('offline');
    globalThis.fetch = async () => {
      throw networkError;
    };
    await reportFrontendError(new Error('failure'));
    assert.deepEqual(errors, [
      ['Frontend error reporting failed', networkError],
    ]);
  });
});
