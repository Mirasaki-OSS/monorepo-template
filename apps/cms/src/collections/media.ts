import type { CollectionConfig } from 'payload';
import { manageContent } from '../access';

export const Media: CollectionConfig = {
	slug: 'media',
	access: {
		read: () => true,
		create: manageContent,
		update: manageContent,
		delete: manageContent,
	},
	upload: {
		staticDir: process.env.CMS_MEDIA_DIR || 'media',
		mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
	},
	fields: [{ name: 'alt', type: 'text', required: true }],
};
