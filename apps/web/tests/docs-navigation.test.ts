import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type * as PageTree from 'fumadocs-core/page-tree';
import { getWorkspaceDocsNavigation } from '../src/lib/docs-navigation';

describe('workspace docs navigation', () => {
  it('groups entry pages and reuses their sidebar icons', () => {
    const pages = [
      { slugs: ['apps', 'web'], url: '/docs/apps/web', data: { title: 'Web' } },
      { slugs: ['apps', 'cms'], url: '/docs/apps/cms', data: { title: 'CMS' } },
      {
        slugs: ['apps', 'cms', 'setup'],
        url: '/docs/apps/cms/setup',
        data: { title: 'Setup' },
      },
      {
        slugs: ['packages', 'api'],
        url: '/docs/packages/api',
        data: { title: 'API' },
      },
      {
        slugs: ['guides', 'intro'],
        url: '/docs/guides/intro',
        data: { title: 'Intro' },
      },
    ];
    const tree: PageTree.Root = {
      name: 'Docs',
      children: [
        {
          type: 'folder',
          name: 'CMS',
          icon: 'cms-icon',
          index: { type: 'page', name: 'CMS', url: '/docs/apps/cms' },
          children: [],
        },
        { type: 'page', name: 'Web', url: '/docs/apps/web', icon: 'web-icon' },
      ],
    };
    assert.deepEqual(getWorkspaceDocsNavigation(pages, tree), [
      {
        title: 'Apps',
        entries: [
          { title: 'CMS', url: '/docs/apps/cms', icon: 'cms-icon' },
          { title: 'Web', url: '/docs/apps/web', icon: 'web-icon' },
        ],
      },
      {
        title: 'Packages',
        entries: [{ title: 'API', url: '/docs/packages/api', icon: undefined }],
      },
    ]);
  });
});
