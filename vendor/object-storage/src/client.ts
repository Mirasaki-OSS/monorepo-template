'use client';

import { createElement, useEffect, useId, useState } from 'react';
import {
	isStorageObjectKey,
	isStorageOwnerId,
	isStorageProfileName,
	parseStorageBaseUrl,
} from './protocol';

export function createObjectStorageClient(options: {
	baseUrl: string;
	profile: string;
}) {
	if (!isStorageProfileName(options.profile)) {
		throw new Error('Invalid object storage profile');
	}
	const base = parseStorageBaseUrl(options.baseUrl);
	const profileUrl = `${base.href.replace(/\/$/, '')}/${options.profile}`;
	const matchesObject = (value: string) => {
		try {
			const url = new URL(value);
			const prefix = `${new URL(profileUrl).pathname}/`;
			const [owner, key, ...extra] = url.pathname
				.slice(prefix.length)
				.split('/');
			return (
				url.origin === base.origin &&
				!url.search &&
				!url.hash &&
				url.pathname.startsWith(prefix) &&
				owner !== undefined &&
				key !== undefined &&
				extra.length === 0 &&
				isStorageOwnerId(owner) &&
				isStorageObjectKey(key)
			);
		} catch {
			return false;
		}
	};
	return {
		async getProfile(): Promise<{ allowedMimeTypes: string[] }> {
			const response = await fetch(profileUrl, { credentials: 'include' });
			if (!response.ok)
				throw new Error(`Loading upload settings failed (${response.status})`);
			const data: unknown = await response.json();
			if (
				!data ||
				typeof data !== 'object' ||
				!('allowedMimeTypes' in data) ||
				!Array.isArray(data.allowedMimeTypes) ||
				data.allowedMimeTypes.length === 0 ||
				!data.allowedMimeTypes.every(
					(type: unknown) => typeof type === 'string' && type.length > 0
				)
			) {
				throw new Error('Invalid object storage profile response');
			}
			return { allowedMimeTypes: data.allowedMimeTypes };
		},
		async upload(file: File): Promise<string> {
			const response = await fetch(profileUrl, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': file.type },
				body: file,
			});
			if (!response.ok) throw new Error(`Upload failed (${response.status})`);
			const data: unknown = await response.json();
			if (
				!data ||
				typeof data !== 'object' ||
				!('url' in data) ||
				typeof data.url !== 'string' ||
				!matchesObject(data.url)
			) {
				throw new Error('Invalid object storage response');
			}
			return data.url;
		},
		async delete(url: string): Promise<void> {
			if (!matchesObject(url)) return;
			const response = await fetch(url, {
				method: 'DELETE',
				credentials: 'include',
			});
			if (!response.ok) throw new Error(`Delete failed (${response.status})`);
		},
	};
}

export type ObjectStorageUploadProps = {
	client: ReturnType<typeof createObjectStorageClient>;
	onUploaded: (url: string) => void | Promise<void>;
	onError: (error: unknown) => void;
	label: string;
	disabled?: boolean;
	className?: string;
};

export function ObjectStorageUpload({
	client,
	onUploaded,
	onError,
	label,
	disabled,
	className,
}: ObjectStorageUploadProps) {
	const id = useId();
	const [pending, setPending] = useState(false);
	const [profile, setProfile] = useState<
		| { client: typeof client; accept: string }
		| { client: typeof client; error: string }
	>();
	useEffect(() => {
		let active = true;
		client.getProfile().then(
			({ allowedMimeTypes }) => {
				if (active) setProfile({ client, accept: allowedMimeTypes.join(',') });
			},
			(error: unknown) => {
				if (active)
					setProfile({
						client,
						error:
							error instanceof Error
								? error.message
								: 'Loading upload settings failed',
					});
			}
		);
		return () => {
			active = false;
		};
	}, [client]);
	const current = profile?.client === client ? profile : undefined;
	return createElement(
		'div',
		{ className },
		createElement('label', { htmlFor: id }, label),
		createElement('input', {
			id,
			type: 'file',
			accept: current && 'accept' in current ? current.accept : undefined,
			disabled: disabled || pending || !current || 'error' in current,
			'aria-disabled': disabled || pending || !current || 'error' in current,
			onChange: async (event: React.ChangeEvent<HTMLInputElement>) => {
				const file = event.currentTarget.files?.[0];
				event.currentTarget.value = '';
				if (!file) return;
				setPending(true);
				try {
					await onUploaded(await client.upload(file));
				} catch (error) {
					onError(error);
				} finally {
					setPending(false);
				}
			},
		}),
		current && 'error' in current
			? createElement('p', { role: 'alert' }, current.error)
			: null
	);
}
