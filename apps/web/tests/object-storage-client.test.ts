import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createObjectStorageClient } from '@md-oss/object-storage/client';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const baseUrl = 'https://api.example.com/api/v1/storage';
const url = `${baseUrl}/avatars/alice/8cd2ad2a-464b-4d60-8999-6d3e2e0dfe5a`;

describe('object storage client', () => {
  it('loads upload types from the configured profile', async () => {
    let requestUrl = '';
    globalThis.fetch = async (input) => {
      requestUrl = String(input);
      return Response.json({ allowedMimeTypes: ['image/png'] });
    };
    const client = createObjectStorageClient({ baseUrl, profile: 'avatars' });
    assert.deepEqual(await client.getProfile(), {
      allowedMimeTypes: ['image/png'],
    });
    assert.equal(requestUrl, `${baseUrl}/avatars`);
    globalThis.fetch = async () =>
      Response.json({ allowedMimeTypes: ['image/png', 123] });
    await assert.rejects(
      client.getProfile(),
      /Invalid object storage profile response/
    );
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(
      client.getProfile(),
      /Loading upload settings failed \(503\)/
    );
  });

  it('uploads with credentials and only deletes storage URLs', async () => {
    const requests: { input: string; init?: RequestInit }[] = [];
    globalThis.fetch = async (input, init) => {
      requests.push({ input: String(input), init });
      return init?.method === 'POST'
        ? Response.json({ url }, { status: 201 })
        : new Response(null, { status: 204 });
    };
    const client = createObjectStorageClient({ baseUrl, profile: 'avatars' });
    assert.equal(
      await client.upload(
        new File(['image'], 'avatar.png', { type: 'image/png' })
      ),
      url
    );
    await client.delete('data:image/png;base64,abc');
    await client.delete('https://other.example/avatar');
    await client.delete(url);
    assert.equal(requests.length, 2);
    assert.equal(requests[0]?.init?.credentials, 'include');
    assert.equal(requests[1]?.input, url);
    assert.equal(requests[1]?.init?.method, 'DELETE');
  });

  it('rejects invalid responses and HTTP failures', async () => {
    const client = createObjectStorageClient({ baseUrl, profile: 'avatars' });
    globalThis.fetch = async () =>
      Response.json({ url: 'https://evil.example/x' });
    await assert.rejects(
      client.upload(new File(['x'], 'x.png')),
      /Invalid object storage response/
    );
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(client.delete(url), /Delete failed \(503\)/);
  });
});
