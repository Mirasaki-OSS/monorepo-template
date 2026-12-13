import { clientEnv } from '@/lib/client/env';
import { getBlogPosts } from '@/lib/cms-blog';
import { renderFeed } from '../feed';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { docs } = await getBlogPosts({ limit: 50 });
  return new Response(
    renderFeed(
      docs,
      clientEnv.NEXT_PUBLIC_APP_URL,
      clientEnv.NEXT_PUBLIC_APP_NAME
    ),
    {
      headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
    }
  );
}
