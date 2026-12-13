import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAuthClient } from 'better-auth/react';
import { createElement, type PropsWithChildren } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Auth } from '../src/components/auth/auth';
import { AuthError } from '../src/components/auth/auth-error';
import { AuthProvider } from '../src/components/auth/auth-provider';
import { AuthPage } from '../src/components/auth/pages/auth-page';

const authClient = createAuthClient({ baseURL: 'https://auth.example.com' });
function Link({ href, children }: PropsWithChildren<{ href: string }>) {
	return createElement('a', { href }, children);
}
function render(
	child: React.ReactNode,
	options?: {
		errorPath?: string;
		cancelledTitle?: string;
		passwordEnabled?: boolean;
	}
) {
	return renderToStaticMarkup(
		createElement(
			AuthProvider,
			{
				authClient,
				navigate: () => {},
				Link,
				basePaths: {
					auth: '/login',
					settings: '/settings',
					organization: '/organization',
				},
				viewPaths: {
					auth: { error: options?.errorPath ?? 'error', signIn: 'enter' },
				},
				emailAndPassword: { enabled: options?.passwordEnabled ?? true },
				localization: options?.cancelledTitle
					? { auth: { callbackCancelledTitle: options.cancelledTitle } }
					: undefined,
			},
			child
		)
	);
}

describe('authentication error view', () => {
	it('routes the default and custom error views instead of throwing', async () => {
		const defaultPage = await AuthPage({
			path: 'error',
			notFound: () => {
				throw new Error('not found');
			},
		});
		assert.match(render(defaultPage), /Something went wrong/);
		const customPage = await AuthPage({
			path: 'failure',
			notFound: () => {
				throw new Error('not found');
			},
			viewPaths: { auth: { error: 'failure' } },
		});
		assert.match(
			render(customPage, { errorPath: 'failure' }),
			/Something went wrong/
		);
		assert.match(
			render(createElement(Auth, { view: 'error' })),
			/href="\/login\/enter"/
		);
	});

	it('renders localized known failures and ignores untrusted descriptions and success flags', () => {
		const cancelled = render(
			createElement(AuthError, {
				search: '?error=access_denied&error_description=private_details',
			})
		);
		assert.match(cancelled, /Authentication was cancelled/);
		assert.doesNotMatch(cancelled, /private_details/);
		const unknown = render(
			createElement(AuthError, { search: '?error=unknown&result=success' })
		);
		assert.match(unknown, /Something went wrong/);
		assert.doesNotMatch(unknown, /All set/);
		assert.match(
			render(createElement(AuthError, { search: '?error=access_denied' }), {
				cancelledTitle: 'Cancelled locally',
			}),
			/Cancelled locally/
		);
	});

	it('links expired password resets to recovery only when password sign-in is enabled', () => {
		const search = '?error=expired_token&flow=password_reset';
		assert.match(
			render(createElement(AuthError, { search })),
			/href="\/login\/forgot-password"/
		);
		assert.match(
			render(createElement(AuthError, { search }), { passwordEnabled: false }),
			/href="\/login\/enter"/
		);
	});

	it('only offers a same-origin continuation and uses the configured sign-in path', () => {
		const safe = render(
			createElement(AuthError, {
				search: '?error=session_check_failed&next=%2Fdashboard',
			})
		);
		assert.match(safe, /href="\/dashboard"/);
		assert.match(safe, /href="\/login\/enter"/);
		const external = render(
			createElement(AuthError, { search: '?next=%2F%2Fevil.example' })
		);
		assert.doesNotMatch(external, /evil\.example/);
		assert.match(external, /href="\/login\/enter"/);
	});

	it('passes query data through the routed view', async () => {
		const page = await AuthPage({
			path: 'error',
			search: '?error=access_denied',
			notFound: () => {
				throw new Error('not found');
			},
		});
		assert.match(render(page), /Authentication was cancelled/);
	});
});
