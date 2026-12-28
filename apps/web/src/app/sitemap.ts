import type { MetadataRoute } from 'next';
import { clientEnv } from '@/lib/client/env';
import { source } from '@/lib/source';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = clientEnv.NEXT_PUBLIC_APP_URL;
  const paths = ['', ...source.getPages().map((page) => page.url)];

  return paths.map((path) => ({
    url: `${baseUrl}${path}`,
    changeFrequency: 'daily',
    priority: path === '' ? 1 : 0.7,
  }));
}
