export type ObjectStorageResolvers = {
	/**
	 * Resolves the directory path for the given identifier inside the configured/used storage provider.
	 * @param id The identifier for which the path is being resolved.
	 * @returns The resolved directory path.
	 */
	directory: (id: string) => string;
	/**
	 * Resolves the object name for the given identifier.
	 * @param id The identifier for which the object name is resolved.
	 * @returns The resolved object name.
	 * @default The identifier itself is used as the object name.
	 */
	name?: (id: string) => string;
};

export enum ObjectStorageProvider {
	LOCAL = 'fs',
}

export enum ObjectStorageVisibility {
	PUBLIC = 'public',
	PRIVATE = 'private',
}

export type ObjectStorageTransformers = {
	/**
	 * Transforms the input buffer when loading.
	 * Useful for applying transformations like decompression, or decryption.
	 * @param data The input buffer to be transformed.
	 * @returns A promise that resolves to the transformed buffer.
	 */
	load: (data: Buffer) => Promise<Buffer>;
	/**
	 * Transforms the input buffer when saving.
	 * Useful for applying transformations like compression, encryption, or format conversion before saving.
	 * @param data The input buffer to be transformed.
	 * @returns A promise that resolves to the transformed buffer.
	 */
	save: (data: Buffer) => Promise<Buffer>;
};

export type ObjectStorageConfig = {
	/**
	 * The provider of the object storage (e.g., local filesystem, cloud provider).
	 */
	provider: ObjectStorageProvider;
	/**
	 * The default visibility of the stored objects (public or private).
	 */
	defaultVisibility: ObjectStorageVisibility;
	/**
	 * The maximum allowed size of the stored objects in bytes.
	 */
	maxSize: number;
	/**
	 * Optional transformers to apply custom transformations when loading or saving objects.
	 */
	transformers?: ObjectStorageTransformers;
	/**
	 * The list of allowed MIME types for the stored objects.
	 */
	allowedMimeTypes: string[];
	/**
	 * The resolvers for object storage paths and names.
	 */
	resolvers: ObjectStorageResolvers;
};

export type ObjectStorageProfile = ObjectStorageConfig & {
	contentType: string;
	process: (buffer: Buffer, contentType: string) => Promise<Buffer>;
};

export type ObjectStorage = {
	id: string;
	config: ObjectStorageConfig;
};

export type ObjectStorageWithBuffer = ObjectStorage & {
	buffer: Buffer;
};
