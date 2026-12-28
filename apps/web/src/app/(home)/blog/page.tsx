import type { Metadata } from 'next';
import Link from 'next/link';
import { getBlogPosts, getBlogTaxonomy } from '@/lib/cms-blog';
import { PostCard } from './_components';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Blog',
  alternates: { types: { 'application/rss+xml': '/blog/feed.xml' } },
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string | string[];
    q?: string | string[];
    category?: string | string[];
    tag?: string | string[];
  }>;
}) {
  const raw = await searchParams;
  const params = {
    page: first(raw.page),
    q: first(raw.q),
    category: first(raw.category),
    tag: first(raw.tag),
  };
  const parsedPage = Number(params.page);
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const search = params.q?.trim().slice(0, 200) ?? '';
  const [categories, tags] = await Promise.all([
    getBlogTaxonomy('categories'),
    getBlogTaxonomy('tags'),
  ]);
  const category = categories.find((item) => item.slug === params.category);
  const tag = tags.find((item) => item.slug === params.tag);
  const invalidFilter =
    (!!params.category && !category) || (!!params.tag && !tag);
  const posts = invalidFilter
    ? { docs: [], hasNextPage: false, hasPrevPage: false }
    : await getBlogPosts({
        page,
        search,
        category: category?.id,
        tag: tag?.id,
      });
  const pageUrl = (number: number) => {
    const query = new URLSearchParams();
    if (search) query.set('q', search);
    if (params.category) query.set('category', params.category);
    if (params.tag) query.set('tag', params.tag);
    query.set('page', String(number));
    return `/blog?${query}`;
  };

  return (
    <main className="mx-auto w-full max-w-6xl py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">Blog</h1>
          <p className="mt-2 text-muted-foreground">
            Ideas, updates, and stories.
          </p>
        </div>
        <Link href="/blog/feed.xml" className="text-sm underline">
          RSS feed
        </Link>
      </div>
      <form className="my-8 flex flex-wrap items-end gap-3" action="/blog">
        <label className="grid gap-1 text-sm">
          Search
          <input
            name="q"
            defaultValue={search}
            maxLength={200}
            className="rounded-md border bg-background px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Category
          <select
            name="category"
            defaultValue={params.category ?? ''}
            className="rounded-md border bg-background px-3 py-2"
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Tag
          <select
            name="tag"
            defaultValue={params.tag ?? ''}
            className="rounded-md border bg-background px-3 py-2"
          >
            <option value="">All tags</option>
            {tags.map((item) => (
              <option key={item.id} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground"
        >
          Filter
        </button>
      </form>
      {posts.docs.length === 0 ? (
        <p className="text-muted-foreground">No published posts found.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {posts.docs.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
      <nav aria-label="Blog pages" className="mt-10 flex gap-4">
        {posts.hasPrevPage && <Link href={pageUrl(page - 1)}>Previous</Link>}
        {posts.hasNextPage && <Link href={pageUrl(page + 1)}>Next</Link>}
      </nav>
    </main>
  );
}
