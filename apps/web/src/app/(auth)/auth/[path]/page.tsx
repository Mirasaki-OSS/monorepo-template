import { AuthPage as AuthPageComponent } from '@md-oss/auth-ui/components/auth/pages/auth-page';
import { extendedViewPaths } from '@md-oss/auth-ui/components/auth/pages/view-paths';
import { notFound } from 'next/navigation';
import { customExtendedViewPaths } from '@/lib/view-paths';

export default async function AuthPage({
  params,
  searchParams,
}: {
  params: Promise<{
    path: string;
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { path } = await params;
  const isErrorView =
    path ===
    (customExtendedViewPaths.auth?.error ?? extendedViewPaths.auth.error);
  const search = new URLSearchParams();
  if (isErrorView) {
    const query = await searchParams;
    for (const key of ['error', 'code', 'flow', 'source', 'next']) {
      const value = query[key];
      if (typeof value === 'string') search.set(key, value);
    }
  }

  return (
    <AuthPageComponent
      path={path}
      search={isErrorView ? search.toString() : undefined}
      notFound={notFound}
      viewPaths={customExtendedViewPaths}
      slotProps={{
        auth: {
          socialLayout: 'horizontal',
          socialPosition: 'top',
        },
      }}
    />
  );
}
