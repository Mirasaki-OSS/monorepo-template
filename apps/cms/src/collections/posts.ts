import type { CollectionConfig } from 'payload';
import { manageContent, readPublishedPosts } from '../access';

export const Posts: CollectionConfig = {
	slug: 'posts',
	admin: { useAsTitle: 'title', defaultColumns: ['title', 'slug', '_status'] },
	access: {
		create: manageContent,
		read: readPublishedPosts,
		update: manageContent,
		delete: manageContent,
		readVersions: manageContent,
	},
	versions: { drafts: true },
	hooks: {
		beforeChange: [
			({ data, originalDoc }) => {
				if (
					data._status === 'published' &&
					!data.publishedAt &&
					!originalDoc?.publishedAt
				) {
					data.publishedAt = new Date().toISOString();
				}
				return data;
			},
		],
	},
	fields: [
		{ name: 'title', type: 'text', required: true },
		{
			name: 'slug',
			type: 'text',
			required: true,
			unique: true,
			validate: (value: string | null | undefined) =>
				!value || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
					? true
					: 'Use lowercase letters, numbers, and single hyphens.',
		},
		{ name: 'excerpt', type: 'textarea', required: true },
		{ name: 'cover', type: 'upload', relationTo: 'media' },
		{
			name: 'authors',
			type: 'relationship',
			relationTo: 'authors',
			hasMany: true,
		},
		{
			name: 'categories',
			type: 'relationship',
			relationTo: 'categories',
			hasMany: true,
		},
		{ name: 'tags', type: 'relationship', relationTo: 'tags', hasMany: true },
		{
			name: 'publishedAt',
			type: 'date',
			admin: { date: { pickerAppearance: 'dayAndTime' } },
		},
		{
			name: 'seo',
			type: 'group',
			fields: [
				{ name: 'title', type: 'text' },
				{ name: 'description', type: 'textarea' },
				{ name: 'image', type: 'upload', relationTo: 'media' },
			],
		},
		{ name: 'content', type: 'richText', required: true },
	],
};
