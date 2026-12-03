# @md-oss/auth-ui

Authentication components, Better Auth UI plugins, and React Email templates built on `@md-oss/design-system`.

## Features

- Sign-in, sign-up, password reset, authentication error, and account settings views
- User avatar and account menu components
- UI plugins for API keys, passkeys, magic links, usernames, themes, and account deletion
- Account security, linked accounts, and session management components
- Customizable React Email templates for authentication and account events

## Installation

```bash
pnpm add @md-oss/auth-ui @md-oss/design-system react react-dom tailwindcss @tanstack/react-query better-auth
```

In this monorepo, use `workspace:^` for the `@md-oss` dependencies instead. Configure Better Auth and its client separately, including the server and client plugins needed by the features you enable.

For Tailwind CSS v4, include the design system styles and this package's source scanner in your global CSS:

```css
@import "@md-oss/design-system/styles/globals.css";
@import "@md-oss/auth-ui/styles.css";
```

The package publishes its source so Tailwind can discover its classes. Next.js consumers using workspace source exports should also add `@md-oss/auth-ui` and `@md-oss/design-system` to `transpilePackages`.

## Provider setup

Provide a Better Auth client, a React Query client, navigation, and a link component. The following example uses the Next.js App Router; `authClient` is your application's configured client.

```tsx
'use client';

import { AuthProvider } from '@md-oss/auth-ui/components/auth/auth-provider';
import { magicLinkPlugin } from '@md-oss/auth-ui/lib/auth/magic-link-plugin';
import { DesignSystemProvider } from '@md-oss/design-system/provider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { authClient } from './auth-client';

export function Providers({ children }: { children: ReactNode }) {
	const router = useRouter();
	const [queryClient] = useState(() => new QueryClient());

	return (
		<DesignSystemProvider useToaster>
			<QueryClientProvider client={queryClient}>
				<AuthProvider
					authClient={authClient}
					queryClient={queryClient}
					basePaths={{
						auth: '/auth',
						settings: '/settings',
						organization: '/organization',
					}}
					Link={Link}
					navigate={({ to, replace }) =>
						replace ? router.replace(to) : router.push(to)
					}
					emailAndPassword={{ enabled: true }}
					plugins={[magicLinkPlugin()]}
				>
					{children}
				</AuthProvider>
			</QueryClientProvider>
		</DesignSystemProvider>
	);
}
```

The magic-link UI plugin requires matching Better Auth server and client plugins and an email delivery implementation. The same applies to API key, passkey, and username features: UI plugins do not configure the backend.

## Auth and settings pages

`AuthPage` and `SettingsPage` validate the requested view path, call your `notFound` callback for unknown paths, and render the corresponding view. Use the same `viewPaths` overrides on the provider and pages when customizing routes.

The built-in error view handles `/auth/error` (or `viewPaths.auth.error`) and
uses localized messages for known Better Auth error codes. Unknown errors show
a generic message; raw query descriptions are never displayed. A `next` query
parameter offers a continuation link only for same-origin paths. Configure Better
Auth's `onAPIError.errorURL` or an `errorCallbackURL` to point to this view when
you want backend callbacks to use it.

```tsx
// app/auth/[path]/page.tsx
import { AuthPage } from '@md-oss/auth-ui/components/auth/pages/auth-page';
import { notFound } from 'next/navigation';

export default async function Page({
	params,
}: {
	params: Promise<{ path: string }>;
}) {
	const { path } = await params;
	return <AuthPage path={path} notFound={notFound} />;
}
```

For settings, render `SettingsPage` from `components/auth/pages/settings-page` with `path`, `notFound`, and a `queryClient`. Both page components accept `className`, `classNames`, and `slotProps`. `components/auth/pages/view-paths` exports `extendedViewPaths`, `mergeViewPaths`, and `PartialExtendedViewPaths`.

Render `UserButton` from `components/auth/user/user-button` inside the provider for an account menu. Its `links` option adds custom menu entries and `hideSettings` hides the built-in settings link.

Custom additional-field renderers receive the current `value`, `onChange`,
`onBlur`, and validation state. Call `onChange` with the typed value and
`onBlur` when the field loses focus; the form submits the controlled value.

## UI plugins

Import plugin factories from `lib/auth` and pass them to `AuthProvider`:

| Entrypoint                   | UI feature                                       |
| ---------------------------- | ------------------------------------------------ |
| `api-key-plugin`             | Create and manage API keys                       |
| `passkey-plugin`             | Sign in and manage passkeys                      |
| `magic-link-plugin`          | Magic-link sign-in                               |
| `username-plugin`            | Username sign-in and profile fields              |
| `theme-plugin`               | Appearance settings and user-menu theme controls |
| `clear-user-sessions-plugin` | Clear sessions in account settings               |
| `delete-user-plugin`         | Account deletion                                 |

For `themePlugin`, pass a `useTheme` hook (for example from `next-themes`) or a live `theme` and `setTheme` pair. If combining `clearUserSessionsPlugin` and `deleteUserPlugin`, register the sessions plugin first so its control appears in the danger zone.

## Email templates

Templates are React Email components; render them and deliver the result with your email provider:

```tsx
import { EmailVerificationEmail } from '@md-oss/auth-ui/components/auth/email/email-verification';
import { render } from 'react-email';

const html = await render(
	<EmailVerificationEmail
		url="https://example.com/verify?token=example"
		email="user@example.com"
		appName="Example"
		expirationMinutes={60}
	/>
);
```

Install `react-email` directly when using its `render` API. Other templates cover magic links, OTP, password reset and change, email change and verification, new devices, and account deletion. Templates expose props for branding, colors, localization, and other customization; inspect the template's exported props type for supported options. This package renders templates but does not send email.

## Entrypoints and migration

Components are exported under `components/auth/*`; plugin factories and related helpers are under `lib/auth/*`. These replace the corresponding `@md-oss/design-system/components/auth/*` and `@md-oss/design-system/lib/auth/*` entrypoints. Shared UI primitives remain in `@md-oss/design-system`.
