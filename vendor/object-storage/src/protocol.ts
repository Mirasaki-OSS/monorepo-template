export const DEFAULT_OBJECT_STORAGE_PATH = '/api/v1/storage';
export const AVATAR_PROFILE_NAME = 'avatars';

const identifierPattern = /^[a-zA-Z0-9_-]+$/;
const objectKeyPattern =
	/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isIdentifier(value: string, maxLength: number): boolean {
	return (
		value.length > 0 &&
		value.length <= maxLength &&
		identifierPattern.test(value)
	);
}

export const isStorageProfileName = (value: string) => isIdentifier(value, 64);
export const isStorageOwnerId = (value: string) => isIdentifier(value, 128);
export const isStorageObjectId = (value: string) => isIdentifier(value, 200);
export const isStorageObjectKey = (value: string) =>
	objectKeyPattern.test(value);

export function parseStorageBaseUrl(value: string): URL {
	const base = new URL(value);
	if (
		!['http:', 'https:'].includes(base.protocol) ||
		base.username ||
		base.password ||
		base.search ||
		base.hash
	) {
		throw new Error('Invalid object storage base URL');
	}
	return base;
}

export function defaultStorageBaseUrl(apiUrl: string): string {
	return `${apiUrl.replace(/\/$/, '')}${DEFAULT_OBJECT_STORAGE_PATH}`;
}
