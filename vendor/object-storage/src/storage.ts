import { isStorageObjectId, isStorageProfileName } from './protocol';
import { LocalStorageProvider } from './providers/local';
import { type ObjectStorageProfile, ObjectStorageProvider } from './types';

export class ObjectStorageInputError extends Error {}

export function createObjectStorage(
	profiles: Record<string, ObjectStorageProfile>
) {
	const provider = new LocalStorageProvider();
	for (const [name, profile] of Object.entries(profiles)) {
		if (
			!isStorageProfileName(name) ||
			!Number.isSafeInteger(profile.maxSize) ||
			profile.maxSize <= 0 ||
			!profile.allowedMimeTypes.length
		) {
			throw new Error(`Invalid object storage profile: ${name}`);
		}
	}

	function object(profileName: string, id: string) {
		const config = Object.hasOwn(profiles, profileName)
			? profiles[profileName]
			: undefined;
		if (!config || !isStorageObjectId(id)) {
			throw new ObjectStorageInputError('Invalid profile or object identifier');
		}
		if (config.provider !== ObjectStorageProvider.LOCAL) {
			throw new Error(`Unsupported storage provider: ${config.provider}`);
		}
		return { id, config };
	}

	return {
		profiles,
		async save(
			profileName: string,
			id: string,
			buffer: Buffer,
			contentType: string
		) {
			const obj = object(profileName, id);
			if (
				buffer.length === 0 ||
				buffer.length > obj.config.maxSize ||
				!obj.config.allowedMimeTypes.includes(contentType)
			) {
				throw new ObjectStorageInputError('Invalid file size or content type');
			}
			const processed = await obj.config.process(buffer, contentType);
			if (!processed.length || processed.length > obj.config.maxSize) {
				throw new ObjectStorageInputError('Processed file exceeds size limit');
			}
			const stored = obj.config.transformers
				? await obj.config.transformers.save(processed)
				: processed;
			await provider.save({ ...obj, buffer: stored });
		},
		async read(profileName: string, id: string) {
			const obj = object(profileName, id);
			const buffer = await provider.read(obj);
			return {
				buffer: obj.config.transformers
					? await obj.config.transformers.load(buffer)
					: buffer,
				contentType: obj.config.contentType,
			};
		},
		async delete(profileName: string, id: string) {
			await provider.delete(object(profileName, id));
		},
	};
}
