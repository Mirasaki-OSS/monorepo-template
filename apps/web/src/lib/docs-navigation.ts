import type * as PageTree from 'fumadocs-core/page-tree';
import type { ReactNode } from 'react';

type DocsPage = {
  slugs: string[];
  url: string;
  data: { title: string };
};

export function getWorkspaceDocsNavigation(
  pages: DocsPage[],
  tree: PageTree.Root
) {
  const icons = new Map<string, ReactNode>();
  const visit = (nodes: PageTree.Node[]) => {
    for (const node of nodes) {
      if (node.type === 'page') {
        icons.set(node.url, node.icon);
      } else if (node.type === 'folder') {
        if (node.index) icons.set(node.index.url, node.icon ?? node.index.icon);
        visit(node.children);
      }
    }
  };
  visit(tree.children);

  return [
    { slug: 'apps', title: 'Apps' },
    { slug: 'packages', title: 'Packages' },
    { slug: 'vendor', title: 'Vendor' },
  ]
    .map(({ slug, title }) => ({
      title,
      entries: pages
        .filter((page) => page.slugs.length === 2 && page.slugs[0] === slug)
        .map((page) => ({
          title: page.data.title,
          url: page.url,
          icon: icons.get(page.url),
        }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .filter((group) => group.entries.length > 0);
}
