import { RootProvider } from 'fumadocs-ui/provider/next';

import './global.css';
import { DevUtilities } from '@md-oss/design-system/components/dev-utilities';
import {
  defaultTheme,
  defaultThemes,
} from '@md-oss/design-system/components/theme/registry';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Providers } from '@/components/providers';
import { clientEnv } from '@/lib/client/env';

export const metadata: Metadata = {
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_APP_URL),
  title: clientEnv.NEXT_PUBLIC_APP_NAME,
  description: clientEnv.NEXT_PUBLIC_APP_DESCRIPTION,
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
  openGraph: {
    images: [
      {
        url: '/opengraph-image.png',
        alt: clientEnv.NEXT_PUBLIC_APP_NAME,
      },
    ],
  },
  twitter: { card: 'summary_large_image', images: ['/opengraph-image.png'] },
};

const inter = Inter({
  subsets: ['latin'],
});

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <Providers>
          <RootProvider
            search={{
              enabled: true,
            }}
            theme={{
              themes: [...defaultThemes],
              defaultTheme: defaultTheme,
              forcedTheme: 'dark',
            }}
          >
            {children}
            <DevUtilities enabled={process.env.NODE_ENV !== 'production'} />
          </RootProvider>
        </Providers>
      </body>
    </html>
  );
}
