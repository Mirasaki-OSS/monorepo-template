import { ObjectStorageProvider } from '../types';
import { LocalStorageProvider } from './local';

export * from './abstract';
export * from './local';

export const resolveStorageProvider = (type: ObjectStorageProvider) => {
	switch (type) {
		case ObjectStorageProvider.LOCAL:
			return LocalStorageProvider;
		default:
			throw new Error(`Unsupported storage provider type: ${type}`);
	}
};
