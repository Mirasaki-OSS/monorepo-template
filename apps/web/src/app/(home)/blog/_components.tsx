import Image from 'next/image';
import Link from 'next/link';
import {
  type BlogAuthor,
  type BlogPost,
  getCmsMediaUrl,
  getReadingMinutes,
} from '@/lib/cms-blog';

export function AuthorLink({ author }: { author: BlogAuthor }) {
  return (
    <Link
      href={`/blog/authors/${author.slug}`}
      className="inline-flex items-center gap-2 hover:underline"
    >
      {typeof author.avatar === 'object' && author.avatar?.url ? (
        <Image
          src={getCmsMediaUrl(author.avatar.url)}
          alt={author.avatar.alt}
          width={32}
          height={32}
          unoptimized
          className="size-8 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-muted font-semibold"
        >
          {author.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      {author.name}
    </Link>
  );
}

export function PostMeta({ post }: { post: BlogPost }) {
  const date = post.publishedAt ?? post.createdAt;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
      {post.authors?.map((author) => (
        <AuthorLink key={author.id} author={author} />
      ))}
      <time dateTime={date}>
        {new Intl.DateTimeFormat('en', {
          dateStyle: 'medium',
          timeZone: 'UTC',
        }).format(new Date(date))}
      </time>
      <span>{getReadingMinutes(post.content)} min read</span>
    </div>
  );
}

export function PostCard({ post }: { post: BlogPost }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border bg-card">
      {typeof post.cover === 'object' && post.cover?.url && (
        <Link href={`/blog/${post.slug}`} tabIndex={-1} aria-hidden="true">
          <Image
            src={getCmsMediaUrl(post.cover.url)}
            alt=""
            width={post.cover.width ?? 1200}
            height={post.cover.height ?? 675}
            unoptimized
            className="aspect-video w-full object-cover"
          />
        </Link>
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="text-xl font-semibold">
          <Link href={`/blog/${post.slug}`} className="hover:underline">
            {post.title}
          </Link>
        </h2>
        <p className="flex-1 text-muted-foreground">{post.excerpt}</p>
        <PostMeta post={post} />
      </div>
    </article>
  );
}
