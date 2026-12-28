import type { BlogPost } from '@/lib/cms-blog';

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function renderFeed(
  posts: BlogPost[],
  baseUrl: string,
  siteName: string
) {
  const blogUrl = new URL('/blog', baseUrl).href;
  const items = posts
    .map((post) => {
      const url = new URL(`/blog/${post.slug}`, baseUrl).href;
      return `<item><title>${escapeXml(post.title)}</title><link>${escapeXml(url)}</link><guid>${escapeXml(url)}</guid><description>${escapeXml(post.excerpt)}</description><pubDate>${new Date(post.publishedAt ?? post.createdAt).toUTCString()}</pubDate></item>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escapeXml(siteName)} Blog</title><link>${escapeXml(blogUrl)}</link><description>${escapeXml(siteName)} blog posts</description>${items}</channel></rss>`;
}
