import type { Document, HttpMethods, OperationItem } from 'fumadocs-openapi';
import { z } from 'zod';

const methods = [
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'options',
  'head',
  'trace',
] satisfies HttpMethods[];

const schema = z.looseObject({
  openapi: z.string().regex(/^3\./),
  info: z.looseObject({ title: z.string(), version: z.string() }),
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});

export function getAuthOperationId({ method, path }: OperationItem) {
  const encodedPath = encodeURIComponent(path)
    .replaceAll('~', '%7E')
    .replaceAll('%', '~');
  return `auth-${method}-${encodedPath}`;
}

export function parseAuthApiReference(input: unknown) {
  const parsed = schema.parse(input);
  const operations: OperationItem[] = Object.entries(parsed.paths).flatMap(
    ([path, pathItem]) => {
      if ('$ref' in pathItem) {
        throw new Error(`Unsupported referenced auth API path: ${path}`);
      }
      return methods.flatMap((method) => {
        if (!Object.hasOwn(pathItem, method)) return [];
        z.looseObject({}).parse(pathItem[method]);
        return [{ method, path }];
      });
    }
  );
  if (operations.length === 0) {
    throw new Error('The authentication API schema contains no operations');
  }

  return {
    document: parsed as Document,
    operations,
    toc: operations.map((operation) => ({
      depth: 2,
      title: `${operation.method.toUpperCase()} ${operation.path}`,
      url: `#${getAuthOperationId(operation)}`,
    })),
  };
}
