import { apiKey as apiKeyPlugin } from '@better-auth/api-key';
import { passkey as passkeyPlugin } from '@better-auth/passkey';
import { createAuth } from '@md-oss/auth/server';
import {
	buildAbilityForActor,
	createActorFromUser,
	getPrimaryRole,
} from '@md-oss/authz';
import { TimeMagic } from '@md-oss/common/constants/time';
import { slugify } from '@md-oss/common/utils/strings';
import { createDb } from '@md-oss/db';
import * as schema from '@md-oss/db/schema/auth';
import { emailService } from '@md-oss/email';
import type { BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import {
	captcha as captchaPlugin,
	customSession as customSessionPlugin,
	magicLink as magicLinkPlugin,
	openAPI as openAPIPlugin,
	username as usernamePlugin,
} from 'better-auth/plugins';
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod/v4';
import { serverEnv } from '../env';
import { findTargetUser } from '../modules/users/repo';
import { handleInitialUserRoles } from './init-user-roles';
import { activeSocialProviders, buildSocialProviders } from './providers';

const parsedEnv = serverEnv();
const appPrefix = slugify(parsedEnv.NEXT_PUBLIC_APP_NAME);
const appInitials = appPrefix
	.split('-')
	.map((part) => part[0])
	.join('');

const apiUrl = new URL(parsedEnv.NEXT_PUBLIC_API_URL);
const appUrl = new URL(parsedEnv.NEXT_PUBLIC_APP_URL);

/**
 * Narrowest domain that covers both the API and the web app, so a cookie set by
 * the API is also sent back to it (OAuth state, session) and readable by the app.
 * It is the longest shared hostname suffix:
 * - Siblings: `app.example.com` + `api.example.com` -> `example.com`
 * - Parent/child: `app.example.com` + `api.app.example.com` -> `app.example.com`
 * Returns undefined when there is no shared parent (e.g. `localhost` vs `127.0.0.1`),
 * in which case cookies stay host-only.
 * Must be a bare hostname, never a URL.
 */
const getSharedCookieDomain = (hostA: string, hostB: string) => {
	const labelsA = hostA.split('.').reverse();
	const labelsB = hostB.split('.').reverse();
	const shared: string[] = [];

	for (const [i, label] of labelsA.entries()) {
		if (label !== labelsB[i]) break;
		shared.push(label);
	}

	// A single label is a TLD or a bare host like "localhost"; never a valid cookie scope
	return shared.length >= 2 ? shared.reverse().join('.') : undefined;
};

const sharedCookieDomain = getSharedCookieDomain(
	apiUrl.hostname,
	appUrl.hostname
);
const useCrossSubDomainCookies =
	apiUrl.hostname !== appUrl.hostname && sharedCookieDomain !== undefined;

const plugins = [
	openAPIPlugin({ disableDefaultReference: true }),
	usernamePlugin({
		minUsernameLength: 3,
		maxUsernameLength: 32,
		usernameNormalization(username) {
			return username.trim().toLowerCase();
		},
	}),
	passkeyPlugin({
		origin: appUrl.origin,
		rpName: parsedEnv.NEXT_PUBLIC_APP_NAME,
		// Must be the web app's hostname (or a parent of it), not the API's:
		// browsers reject WebAuthn calls whose rpID isn't a suffix of the page's origin
		rpID: appUrl.hostname,
		registration: {
			requireSession: true,
		},
	}),
	magicLinkPlugin({
		async sendMagicLink(data) {
			await emailService.sendMagicLinkEmail(
				{
					to: {
						email: data.email,
						name: null,
					},
				},
				data
			);
		},
		allowedAttempts: 1,
		disableSignUp: false,
		expiresIn: TimeMagic.SECONDS_PER_MINUTE * 15,
		storeToken: 'hashed',
		rateLimit: {
			max: 5,
			window: TimeMagic.SECONDS_PER_MINUTE,
		},
	}),
	apiKeyPlugin({
		apiKeyHeaders: ['x-api-key'],
		configId: 'default',
		defaultKeyLength: 64,
		defaultPrefix: `${appInitials.toUpperCase()}-`,
		deferUpdates: false,
		disableKeyHashing: false,
		enableMetadata: true,
		enableSessionForAPIKeys: false,
		fallbackToDatabase: false,
		minimumNameLength: 3,
		maximumNameLength: 32,
		minimumPrefixLength: 3,
		maximumPrefixLength: 16,
		rateLimit: {
			enabled: true,
			maxRequests: 100,
			timeWindow: TimeMagic.MILLISECONDS_PER_MINUTE,
		},
		requireName: true,
		startingCharactersConfig: {
			shouldStore: true,
			charactersLength: 6,
		},
	}),
	...(parsedEnv.CLOUDFLARE_TURNSTILE_SECRET_KEY
		? [
				captchaPlugin({
					provider: 'cloudflare-turnstile',
					secretKey: parsedEnv.CLOUDFLARE_TURNSTILE_SECRET_KEY,
					endpoints: [
						'/sign-up/email',
						'/sign-in/email',
						'/sign-in/username',
						'/request-password-reset',
					],
				}),
			]
		: []),
];

const config = {
	appName: parsedEnv.NEXT_PUBLIC_APP_NAME,
	basePath: '/api/auth',
	database: drizzleAdapter(createDb(), {
		provider: 'pg',
		schema: schema,
	}),
	trustedOrigins: [parsedEnv.CORS_ORIGIN],
	secret: parsedEnv.BETTER_AUTH_SECRET,
	baseURL: parsedEnv.NEXT_PUBLIC_API_URL,
	advanced: {
		cookiePrefix: `${appPrefix}-auth`,
		useSecureCookies: parsedEnv.NODE_ENV === 'production',
		// Only needed when the API and app are on different hostnames
		// See https://better-auth.com/docs/concepts/cookies#cross-subdomain-cookies
		...(useCrossSubDomainCookies
			? {
					crossSubDomainCookies: {
						enabled: true,
						domain: sharedCookieDomain,
					},
				}
			: {}),
		database: {
			generateId: () => uuidv7(),
			defaultFindManyLimit: 100,
		},
		skipTrailingSlashes: false,
		trustedProxyHeaders: false,
		ipAddress: {
			disableIpTracking: false,
			ipAddressHeaders: ['x-forwarded-for', 'x-real-ip', 'cf-connecting-ip'],
			ipv6Subnet: 64,
		},
		defaultCookieAttributes: {
			sameSite: 'lax',
			secure: parsedEnv.NODE_ENV === 'production',
			httpOnly: true,
			maxAge: TimeMagic.SECONDS_PER_DAY * 7,
		},
	},
	// Start opt-in functionality
	socialProviders: buildSocialProviders(parsedEnv),
	account: {
		accountLinking: {
			enabled: true,
			allowDifferentEmails: true,
			allowUnlinkingAll: true,
			disableImplicitLinking: false,
			trustedProviders: activeSocialProviders,
			updateUserInfoOnLink: true,
		},
		encryptOAuthTokens: true,
		skipStateCookieCheck: false,
		storeAccountCookie: false,
		storeStateStrategy: 'database',
		updateAccountOnSignIn: true,
	},
	session: {
		freshAge: 60 * 60 * 24, // 1 day
		cookieCache: {
			enabled: false,
		},
		deferSessionRefresh: true,
		disableSessionRefresh: false,
		preserveSessionInDatabase: false,
		storeSessionInDatabase: true,
	},
	telemetry: {
		enabled: false,
	},
	databaseHooks: {
		user: {
			create: {
				async after() {
					await handleInitialUserRoles();
				},
			},
		},
	},
	rateLimit: {
		enabled: true,
		storage: 'memory',
	},
	secrets: [
		{
			value: parsedEnv.BETTER_AUTH_SECRET,
			version: 1,
		},
	],
	logger: {
		disabled: false,
	},
	onAPIError: {
		throw: true,
		onError(error, ctx) {
			console.error('Auth API Error:', error, ctx);
		},
	},
	user: {
		changeEmail: {
			enabled: true,
			updateEmailWithoutVerification: false,
			async sendChangeEmailConfirmation(data) {
				await emailService.sendEmailChangeVerificationEmail(
					{
						to: {
							email: data.user.email,
							name: data.user.name || data.user.email,
						},
					},
					data
				);
			},
		},
		deleteUser: {
			enabled: true,
			async sendDeleteAccountVerification(data) {
				await emailService.sendDeleteAccountVerificationEmail(
					{
						to: {
							email: data.user.email,
							name: data.user.name || data.user.email,
						},
					},
					data
				);
			},
		},
		additionalFields: {
			bio: {
				type: 'string',
				fieldName: 'bio',
				required: false,
				validator: {
					input: z
						.string()
						.max(160, {
							error: 'Bio must be 160 characters or less',
						})
						.nullable(),
				},
			},
		},
	},
	emailAndPassword: {
		enabled: true,
		autoSignIn: true,
		minPasswordLength: 8,
		maxPasswordLength: 128,
		requireEmailVerification: false,
		disableSignUp: false,
		revokeSessionsOnPasswordReset: true,
		async sendResetPassword(data) {
			await emailService.sendResetPasswordEmail(
				{
					to: {
						email: data.user.email,
						name: data.user.name || data.user.email,
					},
				},
				data
			);
		},
	},
	emailVerification: {
		sendOnSignIn: false,
		sendOnSignUp: true,
		autoSignInAfterVerification: true,
		async sendVerificationEmail(data) {
			await emailService.sendEmailVerificationEmail(
				{
					to: {
						email: data.user.email,
						name: data.user.name || data.user.email,
					},
				},
				data
			);
		},
	},
	plugins,
} as const satisfies BetterAuthOptions;

async function getCustomSession({
	user,
	session,
}: Parameters<
	Parameters<
		typeof customSessionPlugin<Record<string, never>, typeof config>
	>[0]
>[0]) {
	const target = await findTargetUser(user.id);

	if (!target) {
		throw new Error('User not found for custom session');
	}

	const actor = createActorFromUser(target.auth);

	return {
		actor,
		user: target.view,
		session,
		ability: buildAbilityForActor(actor),
		primaryRole: getPrimaryRole(actor.roles),
	};
}

const customSession: ReturnType<
	typeof customSessionPlugin<
		Awaited<ReturnType<typeof getCustomSession>>,
		typeof config
	>
> = customSessionPlugin(getCustomSession, config);

const configWithCustomSession: Omit<typeof config, 'plugins'> & {
	readonly plugins: [...typeof config.plugins, typeof customSession];
} = {
	...config,
	plugins: [...config.plugins, customSession],
};

export type Auth = ReturnType<
	typeof createAuth<typeof configWithCustomSession>
>;

export const auth: Auth = createAuth(configWithCustomSession);

/**
 * Re-exports symbols that appear in the inferred type of `createAuth` (`betterAuth`) so declaration emit
 * (TS2883 / “cannot be named without a reference …”) can serialize `.d.ts` output for this package.
 *
 * **Temporary:** remove when better-auth’s (plugins) published types no longer force consumers to
 * anchor these names (see issues below).
 *
 * @see https://github.com/better-auth/better-auth/issues/4250
 * @see https://github.com/better-auth/better-auth/issues/8623
 */
export type { PublicKeyCredentialCreationOptionsJSON } from '@better-auth/passkey/client';
