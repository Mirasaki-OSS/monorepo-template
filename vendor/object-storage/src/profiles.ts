import { ByteMagic } from '@md-oss/common/constants';
import sharp, { type Metadata } from 'sharp';

import { ObjectStorageInputError } from './storage';
import {
	type ObjectStorageProfile,
	ObjectStorageProvider,
	ObjectStorageVisibility,
} from './types';

const avatarImageFormats: Record<string, string> = {
	'image/jpeg': 'jpeg',
	'image/png': 'png',
	'image/webp': 'webp',
};

function handleImageError(error: unknown): never {
	if (
		error instanceof Error &&
		/unsupported image format|corrupt|invalid image|exceeds pixel limit|vipspng|vipsjpeg|vipswebp|libpng|jpegload|webpload/i.test(
			error.message
		)
	) {
		throw new ObjectStorageInputError('Invalid image content', {
			cause: error,
		});
	}
	throw error;
}

export const AvatarStorageConfig: ObjectStorageProfile = {
	provider: ObjectStorageProvider.LOCAL,
	defaultVisibility: ObjectStorageVisibility.PUBLIC,
	maxSize: 1 * ByteMagic.BYTES_PER_MEGABYTE,
	allowedMimeTypes: Object.keys(avatarImageFormats),
	contentType: 'image/webp',
	process: async (buffer, contentType) => {
		const image = sharp(buffer, { limitInputPixels: 16_000_000 });
		let metadata: Metadata;
		try {
			metadata = await image.metadata();
		} catch (error) {
			handleImageError(error);
		}
		const expectedFormat = avatarImageFormats[contentType];
		if (!expectedFormat || metadata.format !== expectedFormat) {
			throw new ObjectStorageInputError('Invalid image content');
		}
		try {
			return await image
				.rotate()
				.resize(256, 256, { fit: 'cover', withoutEnlargement: true })
				.webp()
				.toBuffer();
		} catch (error) {
			handleImageError(error);
		}
	},
	resolvers: {
		directory: () => `/uploads/avatars`,
		name: (userId: string) => `${userId}.webp`,
	},
};

/**
 * Extends the default avatar storage configuration with the provided overrides.
 * Generally used to apply size optimizations and encryption through `transformers`.
 * @param overrides The partial configuration to override the default avatar storage config.
 * @returns The merged object storage configuration for avatars.
 */
export const extendAvatarStorageConfig = (
	overrides: Omit<Partial<ObjectStorageProfile>, 'resolvers'> & {
		resolvers?: Partial<ObjectStorageProfile['resolvers']>;
	}
): ObjectStorageProfile => ({
	...AvatarStorageConfig,
	...overrides,
	resolvers: { ...AvatarStorageConfig.resolvers, ...overrides.resolvers },
});
