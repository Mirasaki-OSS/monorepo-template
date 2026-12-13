import openapiDocument from '@md-oss/api/openapi';
import type { Document } from 'fumadocs-openapi';
import { createOpenAPI } from 'fumadocs-openapi/server';

const openapi = createOpenAPI({
  input: { 'server-api': openapiDocument as Document },
});

export async function getServerApiReference() {
  const source = await openapi.staticSource({ per: 'file' });
  const page = source.files.find((file) => file.type === 'page');
  if (page?.type !== 'page') {
    throw new Error('Failed to generate the server API reference');
  }

  const props = page.data.getOpenAPIPageProps();
  const operations = props.operations ?? [];
  if (page.data.toc.length !== operations.length) {
    throw new Error('Server API operations and table of contents do not match');
  }

  return {
    props,
    toc: page.data.toc.map((item, index) => {
      const operation = operations[index];
      if (!operation) {
        throw new Error('Missing server API operation for table of contents');
      }
      return {
        ...item,
        title: `${operation.method.toUpperCase()} ${operation.path}`,
      };
    }),
  };
}
