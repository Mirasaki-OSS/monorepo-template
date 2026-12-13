import assert from 'node:assert/strict';
import { it } from 'node:test';
import { renderFeed } from '../src/app/(home)/blog/feed';
import {
  type BlogPost,
  getBlogPosts,
  getBlogTaxonomy,
  getReadingMinutes,
} from '../src/lib/cms-blog';

const post: BlogPost = {
  id: 1,
  slug: 'example',
  title: 'Bread & <butter>',
  excerpt: 'A "quoted" example',
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  content: {
    root: {
      type: 'root',
      version: 1,
      direction: null,
      format: '',
      indent: 0,
      children: [{ type: 'text', version: 1, text: 'one '.repeat(201) }],
    },
  },
};

it('computes reading time and escapes RSS content', () => {
  assert.equal(getReadingMinutes(post.content), 2);
  const feed = renderFeed([post], 'https://example.test', 'Example & Co');
  assert.match(feed, /Bread &amp; &lt;butter&gt;/);
  assert.match(feed, /A &quot;quoted&quot; example/);
  assert.match(feed, /https:\/\/example.test\/blog\/example/);
});

it('requests published posts with the selected filters and follows taxonomy pages', async () => {
  const originalFetch = globalThis.fetch;
  const oldUrl = process.env.CMS_API_URL;
  process.env.CMS_API_URL = 'https://cms.example.test';
  const requests: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === '/api/tags') {
      const page = Number(url.searchParams.get('page'));
      return Response.json({
        docs: [{ id: page, name: `Tag ${page}`, slug: `tag-${page}` }],
        hasNextPage: page === 1,
        nextPage: page === 1 ? 2 : null,
      });
    }
    return Response.json({
      docs: [post],
      hasNextPage: false,
      hasPrevPage: false,
    });
  };
  try {
    await getBlogPosts({
      search: 'hello',
      author: 7,
      tag: 8,
      category: 9,
      page: 2,
    });
    const query = requests[0]?.searchParams;
    assert.equal(query?.get('where[_status][equals]'), 'published');
    assert.equal(query?.get('where[or][0][title][like]'), 'hello');
    assert.equal(query?.get('where[authors][equals]'), '7');
    assert.equal(query?.get('where[tags][equals]'), '8');
    assert.equal(query?.get('where[categories][equals]'), '9');
    assert.equal(query?.get('page'), '2');
    assert.equal((await getBlogTaxonomy('tags')).length, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (oldUrl === undefined) delete process.env.CMS_API_URL;
    else process.env.CMS_API_URL = oldUrl;
  }
});
