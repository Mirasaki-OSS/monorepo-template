import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { betterAuth } from 'better-auth';
import { openAPI, username } from 'better-auth/plugins';
import {
  getAuthOperationId,
  parseAuthApiReference,
} from '../src/components/mdx/auth-api-data';

describe('authentication API reference', () => {
  it('creates a unique TOC entry for every core and plugin operation', async () => {
    const auth = betterAuth({
      baseURL: 'http://localhost:4000',
      secret: 'test-secret-with-at-least-32-characters',
      plugins: [openAPI({ disableDefaultReference: true }), username()],
    });
    const schema = await auth.api.generateOpenAPISchema();
    const { operations, toc } = parseAuthApiReference(schema);

    assert.ok(
      operations.some(
        ({ method, path }) => method === 'post' && path === '/sign-in/email'
      )
    );
    assert.ok(
      operations.some(
        ({ method, path }) => method === 'post' && path === '/sign-in/username'
      )
    );
    assert.equal(toc.length, operations.length);
    assert.equal(new Set(toc.map((entry) => entry.url)).size, toc.length);
    for (const [index, operation] of operations.entries()) {
      assert.equal(toc[index]?.url, `#${getAuthOperationId(operation)}`);
      assert.equal(
        toc[index]?.title,
        `${operation.method.toUpperCase()} ${operation.path}`
      );
    }
    assert.notEqual(
      getAuthOperationId({ method: 'get', path: '/x' }),
      getAuthOperationId({ method: 'get', path: '~2Fx' })
    );
  });

  it('rejects invalid schemas rather than showing an empty reference', () => {
    assert.throws(() => parseAuthApiReference({}));
    assert.throws(() =>
      parseAuthApiReference({
        openapi: '3.1.1',
        info: { title: 'Auth', version: '1' },
        paths: {},
      })
    );
    assert.throws(() =>
      parseAuthApiReference({
        openapi: '3.1.1',
        info: { title: 'Auth', version: '1' },
        paths: { '/test': { get: null } },
      })
    );
  });
});
