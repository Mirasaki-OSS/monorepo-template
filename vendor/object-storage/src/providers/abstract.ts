import type Stream from 'node:stream';
import type { ObjectStorage, ObjectStorageWithBuffer } from '../types';

const METHOD_NOT_IMPLEMENTED = 'Method not implemented.';

export type EncryptionOrStreamOptions =
	| {
			key: string;
	  }
	| {
			start: number;
			end: number;
	  };

export class AbstractStorageProvider {
	async sanitizeObjectName(name: string): Promise<string> {
		return name
			.replace(/[^a-zA-Z0-9_\-\\.]/g, '_') // Remove any path traversal characters and sanitize the filename
			.replace(/_{2,}/g, '_') // Replace multiple underscores with a single underscore
			.replace(/^_+|_+$/g, '') // Trim leading and trailing underscores
			.slice(0, 255); // Limit to 255 characters
	}

	async objectPathResolver(_obj: ObjectStorage): Promise<string> {
		throw new Error(METHOD_NOT_IMPLEMENTED);
	}

	/**
	 * Loads the object from the storage provider, applying decryption or stream range options as specified.
	 * @param _obj The object storage instance to load.
	 * @param _encryptionOrStreamOptions The encryption key or stream range options for loading the object.
	 * @example
	 * const storageProvider = new LocalStorageProvider();
	 * const object = { id: 'example-id', config: { resolvers: { directory: (id) => 'dir', name: (id) => 'name' } } };
	 * const passthrough = await storageProvider.load(object, { key: 'encryption-key' });
	 * // or with range options
	 * const rangedPassthrough = await storageProvider.load(object, { start: 0, end: 100 });
	 *
	 * passthrough.pipe(destination); // Pipe the loaded stream to the desired destination (e.g., a writable stream, like an Express Response)
	 * passthrough.on('error', (err) => {
	 *   console.error('Stream error:', err);
	 * });
	 * passthrough.on('end', () => {
	 *   console.log('Stream ended');
	 * });
	 *
	 */
	async load(
		_obj: ObjectStorage,
		_encryptionOrStreamOptions: EncryptionOrStreamOptions
	): Promise<Stream.PassThrough> {
		throw new Error(METHOD_NOT_IMPLEMENTED);
	}

	async save(_obj: ObjectStorageWithBuffer): Promise<void> {
		throw new Error(METHOD_NOT_IMPLEMENTED);
	}

	async delete(_obj: ObjectStorage): Promise<void> {
		throw new Error(METHOD_NOT_IMPLEMENTED);
	}
}
