'use client';

import {
	getAuthResultMessage,
	getSafeAuthRedirect,
	parseAuthResult,
} from '@better-auth-ui/core';
import { useAuth } from '@better-auth-ui/react';
import { Button } from '@md-oss/design-system/components/ui/button';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
} from '@md-oss/design-system/components/ui/card';
import { cn } from '@md-oss/design-system/lib/utils';
import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

export type AuthErrorProps = {
	className?: string;
	/** Override the current URL query, for example when rendering a preview. */
	search?: string;
};

export function AuthError({ className, search }: AuthErrorProps) {
	const { basePaths, emailAndPassword, localization, viewPaths, Link } =
		useAuth();
	const [locationSearch, setLocationSearch] = useState('');
	const titleId = useId();

	useEffect(() => {
		if (search !== undefined) return;
		const update = () => setLocationSearch(window.location.search);
		update();
		window.addEventListener('popstate', update);
		return () => window.removeEventListener('popstate', update);
	}, [search]);

	const params = new URLSearchParams(search ?? locationSearch);
	const errorParams = new URLSearchParams();
	for (const key of ['error', 'code', 'flow', 'source']) {
		const value = params.get(key);
		if (value) errorParams.set(key, value);
	}
	const result = parseAuthResult(errorParams, 'danger');
	const message = getAuthResultMessage(result, localization);
	const next = getSafeAuthRedirect(params.get('next'));
	const signIn = `${basePaths.auth}/${viewPaths.auth.signIn}`;
	const action =
		result.action === 'accountSettings'
			? {
					href: `${basePaths.settings}/${viewPaths.settings.account}`,
					label: localization.auth.callbackViewAccountSettings,
				}
			: result.action === 'forgotPassword' && emailAndPassword?.enabled
				? {
						href: `${basePaths.auth}/${viewPaths.auth.forgotPassword}`,
						label: localization.auth.forgotPassword,
					}
				: { href: signIn, label: localization.auth.signIn };

	return (
		<Card
			role="region"
			aria-labelledby={titleId}
			className={cn('w-full max-w-sm', className)}
		>
			<CardHeader className="gap-4">
				<div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
					<CircleAlert className="size-6" aria-hidden="true" />
				</div>
				<div className="space-y-2">
					<h1 id={titleId} className="text-xl font-semibold tracking-tight">
						{message.title}
					</h1>
					<CardDescription>{message.description}</CardDescription>
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				{next && (
					<Button asChild>
						<Link href={next}>{localization.auth.callbackContinue}</Link>
					</Button>
				)}
				<Button asChild variant={next ? 'outline' : 'default'}>
					<Link href={action.href}>{action.label}</Link>
				</Button>
			</CardContent>
		</Card>
	);
}
