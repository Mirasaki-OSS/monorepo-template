import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import openapiDocument from '@md-oss/api/openapi';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OpenAPIPage } from '../src/components/mdx/openapi-page';
import { getServerApiReference } from '../src/components/mdx/server-api-data';

describe('server API reference', () => {
  it('links every operation to its rendered heading', async () => {
    const { props, toc } = await getServerApiReference();
    const operations = props.operations ?? [];
    const html = renderToStaticMarkup(createElement(OpenAPIPage, props));

    const methods = new Set([
      'get',
      'post',
      'put',
      'patch',
      'delete',
      'options',
      'head',
      'trace',
      'query',
    ]);
    const expected = Object.entries(openapiDocument.paths).flatMap(
      ([path, pathItem]) =>
        Object.keys(pathItem)
          .filter((method) => methods.has(method))
          .map((method) => `${method.toUpperCase()} ${path}`)
    );
    assert.ok(expected.length > 0);
    assert.deepEqual(toc.map((item) => item.title).sort(), expected.sort());
    assert.equal(toc.length, operations.length);
    assert.equal(new Set(toc.map((item) => item.url)).size, toc.length);
    for (const [index, item] of toc.entries()) {
      const operation = operations[index];
      assert.ok(operation);
      assert.equal(
        item.title,
        `${operation.method.toUpperCase()} ${operation.path}`
      );
      assert.ok(
        html.includes(`id="${item.url.slice(1)}"`),
        `Missing heading for ${item.title}`
      );
    }
  });
});
