import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getBlogAuthor, getBlogPosts, getCmsMediaUrl } from '@/lib/cms-blog';
import { PostCard } from '../../_components';

export const dynamic = 'force-dynamic';
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};
const getAuthor = cache(getBlogAuthor);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const author = await getAuthor((await params).slug);
  if (!author) return {};
  return {
    title: author.name,
    description: author.bio || `Posts by ${author.name}`,
    alternates: { canonical: `/blog/authors/${author.slug}` },
  };
}

export default async function AuthorPage({ params, searchParams }: Props) {
  const author = await getAuthor((await params).slug);
  if (!author) notFound();
  const pageParam = (await searchParams).page;
  const rawPage = Number(Array.isArray(pageParam) ? pageParam[0] : pageParam);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const posts = await getBlogPosts({ author: author.id, page });
  return (
    <main className="mx-auto w-full max-w-6xl py-12">
      <Link href="/blog" className="text-sm underline">
        All posts
      </Link>
      <div className="my-6 flex items-center gap-4">
        {typeof author.avatar === 'object' && author.avatar?.url && (
          <Image
            src={getCmsMediaUrl(author.avatar.url)}
            alt={author.avatar.alt}
            width={96}
            height={96}
            unoptimized
            className="size-24 rounded-full object-cover"
          />
        )}
        <div>
          <h1 className="text-4xl font-bold">{author.name}</h1>
          {author.bio && (
            <p className="mt-2 text-muted-foreground">{author.bio}</p>
          )}
        </div>
      </div>
      <div className="mb-8 flex flex-wrap gap-4 text-sm">
        {author.website && (
          <a
            href={author.website}
            rel="noopener noreferrer"
            target="_blank"
            className="underline"
          >
            Website
          </a>
        )}
        {author.socialLinks?.map((link) => (
          <a
            key={`${link.label}-${link.url}`}
            href={link.url}
            rel="noopener noreferrer"
            target="_blank"
            className="underline"
          >
            {link.label}
          </a>
        ))}
      </div>
      <h2 className="mb-4 text-2xl font-semibold">Posts</h2>
      {posts.docs.length ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {posts.docs.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      ) : (
        <p>No published posts yet.</p>
      )}
      <nav aria-label="Author post pages" className="mt-10 flex gap-4">
        {posts.hasPrevPage && (
          <Link href={`/blog/authors/${author.slug}?page=${page - 1}`}>
            Previous
          </Link>
        )}
        {posts.hasNextPage && (
          <Link href={`/blog/authors/${author.slug}?page=${page + 1}`}>
            Next
          </Link>
        )}
      </nav>
    </main>
  );
}
