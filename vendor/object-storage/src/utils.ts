import { createHash } from 'node:crypto';

export const createObjectHash = (data: Buffer): string => {
	return createHash('sha256').update(data).digest('hex');
};
