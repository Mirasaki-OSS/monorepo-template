import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Stream from 'node:stream';
import {
	createDecryptionStream,
	streamWithRange,
} from '@md-oss/security/decryption-stream';

import type { ObjectStorage, ObjectStorageWithBuffer } from '../types';
import {
	AbstractStorageProvider,
	type EncryptionOrStreamOptions,
} from './abstract';

export class LocalStorageProvider extends AbstractStorageProvider {
	async objectPathResolver(obj: ObjectStorage): Promise<string> {
		const providerDirectory = obj.config.resolvers.directory(obj.id);
		const providerFilename = obj.config.resolvers.name?.(obj.id) ?? obj.id;
		if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,254}$/.test(providerFilename)) {
			throw new Error('Invalid storage filename');
		}
		const root = path.resolve(process.cwd());
		const directory = path.resolve(
			root,
			`.${path.sep}${providerDirectory.replace(/^[/\\]+/, '')}`
		);
		if (!directory.startsWith(`${root}${path.sep}`)) {
			throw new Error('Storage directory must be inside the working directory');
		}
		return path.join(directory, providerFilename);
	}

	private async checkDirectory(filePath: string): Promise<void> {
		const directory = path.dirname(filePath);
		if ((await fs.promises.realpath(directory)) !== directory) {
			throw new Error('Storage directory must not contain symbolic links');
		}
	}

	private async createDirectory(directory: string): Promise<void> {
		let current = path.resolve(process.cwd());
		for (const segment of path.relative(current, directory).split(path.sep)) {
			current = path.join(current, segment);
			try {
				await fs.promises.mkdir(current);
			} catch (error) {
				if (
					!(
						error instanceof Error &&
						'code' in error &&
						error.code === 'EEXIST'
					)
				) {
					throw error;
				}
			}
			const entry = await fs.promises.lstat(current);
			if (!entry.isDirectory() || entry.isSymbolicLink()) {
				throw new Error('Storage directory must not contain symbolic links');
			}
		}
	}

	async read(obj: ObjectStorage): Promise<Buffer> {
		const filePath = await this.objectPathResolver(obj);
		await this.checkDirectory(filePath);
		const handle = await fs.promises.open(
			filePath,
			fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW
		);
		try {
			return await handle.readFile();
		} finally {
			await handle.close();
		}
	}

	async load(
		obj: ObjectStorage,
		encryptionOrStreamOptions: EncryptionOrStreamOptions
	): Promise<Stream.PassThrough> {
		const filePath = await this.objectPathResolver(obj);

		let passthrough: Stream.PassThrough;

		if ('key' in encryptionOrStreamOptions) {
			const { key } = encryptionOrStreamOptions;
			passthrough = createDecryptionStream(filePath, key);
		} else {
			const { start, end } = encryptionOrStreamOptions ?? {};
			passthrough = streamWithRange(filePath, start, end);
		}

		return passthrough;
	}

	async save(obj: ObjectStorageWithBuffer): Promise<void> {
		const filePath = await this.objectPathResolver(obj);
		const dir = path.dirname(filePath);

		await this.createDirectory(dir);
		await this.checkDirectory(filePath);
		const tempPath = path.join(dir, `.${randomUUID()}.tmp`);
		await fs.promises.writeFile(tempPath, obj.buffer, {
			flag: 'wx',
			mode: 0o600,
		});
		try {
			await fs.promises.rename(tempPath, filePath);
		} catch (error) {
			await fs.promises.unlink(tempPath);
			throw error;
		}
	}

	async delete(obj: ObjectStorage): Promise<void> {
		const filePath = await this.objectPathResolver(obj);

		try {
			await this.checkDirectory(filePath);
			await fs.promises.unlink(filePath);
		} catch (error) {
			if (
				!(error instanceof Error && 'code' in error && error.code === 'ENOENT')
			) {
				throw error;
			}
		}
	}
}
