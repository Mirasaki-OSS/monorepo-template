import { z } from 'zod';

const lexicalNode = z.looseObject({ type: z.string(), version: z.number() });
const contentSchema = z.looseObject({
  root: z.looseObject({
    type: z.string(),
    version: z.number(),
    children: z.array(lexicalNode),
    direction: z.enum(['ltr', 'rtl']).nullable(),
    format: z.enum(['left', 'start', 'center', 'right', 'end', 'justify', '']),
    indent: z.number(),
  }),
});
export const mediaSchema = z.object({
  alt: z.string(),
  url: z.string().nullable().optional(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
});
const mediaRelation = z.union([z.number(), mediaSchema]).nullable().optional();
const httpUrl = z
  .url()
  .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol));
const authorSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  avatar: mediaRelation,
  bio: z.string().nullable().optional(),
  website: httpUrl.nullable().optional(),
  socialLinks: z
    .array(z.object({ label: z.string(), url: httpUrl }))
    .nullable()
    .optional(),
});
const taxonomySchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
});
const postSchema = z.object({
  id: z.number(),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  publishedAt: z.string().nullable().optional(),
  cover: mediaRelation,
  authors: z.array(authorSchema).nullable().optional(),
  categories: z.array(taxonomySchema).nullable().optional(),
  tags: z.array(taxonomySchema).nullable().optional(),
  seo: z
    .object({
      title: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      image: mediaRelation,
    })
    .nullable()
    .optional(),
  content: contentSchema,
});
const responseSchema = z.object({
  docs: z.array(postSchema),
  hasNextPage: z.boolean(),
  hasPrevPage: z.boolean(),
});
const authorsSchema = z.object({ docs: z.array(authorSchema) });
const taxonomyResponseSchema = z.object({
  docs: z.array(taxonomySchema),
  hasNextPage: z.boolean(),
  nextPage: z.number().nullable(),
});

export type BlogPost = z.infer<typeof postSchema>;
export type BlogAuthor = z.infer<typeof authorSchema>;
export type BlogTaxonomy = z.infer<typeof taxonomySchema>;

function cmsUrl(name: 'CMS_API_URL' | 'CMS_PUBLIC_URL') {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required to display the blog`);
  const url = new URL(value);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must be an HTTP(S) URL`);
  }
  return url;
}

export function getCmsMediaUrl(path: string) {
  const base = cmsUrl('CMS_PUBLIC_URL');
  const url = new URL(path, base);
  if (url.origin !== base.origin) {
    throw new Error('CMS media URL must use the configured CMS origin');
  }
  return url.href;
}

async function cmsGet(path: string, params: URLSearchParams) {
  const url = new URL(path, cmsUrl('CMS_API_URL'));
  url.search = params.toString();
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok)
    throw new Error(`CMS request failed: HTTP ${response.status}`);
  return response.json();
}

export async function getBlogPosts(options: {
  page?: number;
  slug?: string;
  search?: string;
  category?: number;
  tag?: number;
  author?: number;
  relatedTags?: number[];
  exclude?: number;
  limit?: number;
}) {
  const params = new URLSearchParams({
    'where[_status][equals]': 'published',
    sort: '-publishedAt',
    depth: '2',
    limit: String(options.limit ?? (options.slug ? 1 : 12)),
  });
  if (options.page) params.set('page', String(options.page));
  if (options.slug) params.set('where[slug][equals]', options.slug);
  if (options.search) {
    params.set('where[or][0][title][like]', options.search);
    params.set('where[or][1][excerpt][like]', options.search);
  }
  if (options.category)
    params.set('where[categories][equals]', String(options.category));
  if (options.tag) params.set('where[tags][equals]', String(options.tag));
  if (options.author)
    params.set('where[authors][equals]', String(options.author));
  if (options.relatedTags?.length)
    params.set('where[tags][in]', options.relatedTags.join(','));
  if (options.exclude)
    params.set('where[id][not_equals]', String(options.exclude));
  return responseSchema.parse(await cmsGet('/api/posts', params));
}

export async function getBlogAuthor(slug: string) {
  const params = new URLSearchParams({
    'where[slug][equals]': slug,
    depth: '1',
    limit: '1',
  });
  return authorsSchema.parse(await cmsGet('/api/authors', params)).docs[0];
}

export async function getBlogTaxonomy(collection: 'tags' | 'categories') {
  const docs: BlogTaxonomy[] = [];
  let page = 1;
  while (true) {
    const params = new URLSearchParams({
      sort: 'name',
      limit: '100',
      page: String(page),
    });
    const result = taxonomyResponseSchema.parse(
      await cmsGet(`/api/${collection}`, params)
    );
    docs.push(...result.docs);
    if (!result.hasNextPage) return docs;
    if (!result.nextPage || result.nextPage <= page) {
      throw new Error('CMS returned invalid taxonomy pagination');
    }
    page = result.nextPage;
  }
}

export function getReadingMinutes(content: BlogPost['content']) {
  const words: string[] = [];
  function collect(value: unknown) {
    if (Array.isArray(value)) {
      for (const child of value) collect(child);
    } else if (value && typeof value === 'object') {
      const node = value as Record<string, unknown>;
      if (node.type === 'text' && typeof node.text === 'string')
        words.push(node.text);
      if (node.children) collect(node.children);
      if (node.root) collect(node.root);
    }
  }
  collect(content);
  return Math.max(
    1,
    Math.ceil(words.join(' ').trim().split(/\s+/).filter(Boolean).length / 200)
  );
}
