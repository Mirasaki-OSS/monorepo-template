import { RichText } from '@payloadcms/richtext-lexical/react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getBlogPosts, getCmsMediaUrl, mediaSchema } from '@/lib/cms-blog';
import { PostCard, PostMeta } from '../_components';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };
const getPost = cache(
  async (slug: string) => (await getBlogPosts({ slug })).docs[0]
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return {};
  const title = post.seo?.title || post.title;
  const description = post.seo?.description || post.excerpt;
  const image = post.seo?.image || post.cover;
  const images =
    typeof image === 'object' && image?.url
      ? [getCmsMediaUrl(image.url)]
      : undefined;
  const url = `/blog/${post.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title,
      description,
      url,
      images,
      publishedTime: post.publishedAt ?? post.createdAt,
      modifiedTime: post.updatedAt,
      authors: post.authors?.map((author) => author.name),
    },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  const tagIds = post.tags?.map((tag) => tag.id) ?? [];
  const related = tagIds.length
    ? (await getBlogPosts({ relatedTags: tagIds, exclude: post.id, limit: 3 }))
        .docs
    : [];
  return (
    <article className="mx-auto w-full max-w-4xl py-12">
      <Link href="/blog" className="text-sm underline">
        All posts
      </Link>
      <h1 className="mt-4 text-4xl font-bold">{post.title}</h1>
      <p className="my-4 text-lg text-muted-foreground">{post.excerpt}</p>
      <PostMeta post={post} />
      {typeof post.cover === 'object' && post.cover?.url ? (
        <Image
          src={getCmsMediaUrl(post.cover.url)}
          alt={post.cover.alt}
          width={post.cover.width ?? 1200}
          height={post.cover.height ?? 675}
          unoptimized
          className="my-8 h-auto w-full rounded-lg"
        />
      ) : null}
      <RichText
        data={post.content}
        className="mt-8 leading-7 [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-semibold [&_li]:ml-6 [&_ol]:list-decimal [&_p]:my-4 [&_ul]:list-disc"
        converters={({ defaultConverters }) => ({
          ...defaultConverters,
          upload: ({ node }: { node: { value: unknown } }) => {
            const media = mediaSchema.parse(node.value);
            if (!media.url)
              throw new Error('CMS rich text image is missing its URL');
            return (
              <Image
                src={getCmsMediaUrl(media.url)}
                alt={media.alt}
                width={media.width ?? 1200}
                height={media.height ?? 675}
                unoptimized
                className="h-auto max-w-full rounded-lg"
              />
            );
          },
        })}
      />
      <div className="mt-8 flex flex-wrap gap-2">
        {post.categories?.map((category) => (
          <Link
            key={`category-${category.id}`}
            href={`/blog?category=${encodeURIComponent(category.slug)}`}
            className="rounded-full border px-3 py-1 text-sm"
          >
            {category.name}
          </Link>
        ))}
        {post.tags?.map((tag) => (
          <Link
            key={`tag-${tag.id}`}
            href={`/blog?tag=${encodeURIComponent(tag.slug)}`}
            className="rounded-full border px-3 py-1 text-sm"
          >
            #{tag.name}
          </Link>
        ))}
      </div>
      {related.length > 0 && (
        <section className="mt-12" aria-labelledby="related-posts">
          <h2 id="related-posts" className="mb-4 text-2xl font-semibold">
            Related posts
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {related.map((item) => (
              <PostCard key={item.id} post={item} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
