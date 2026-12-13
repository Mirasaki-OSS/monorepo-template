import type {
	CollectionConfig,
	RelationshipFieldSingleValidation,
} from 'payload';
import { hasCmsPermission, manageContent, manageUsers } from '../access';

const httpUrl = (value: string | null | undefined) => {
	if (!value) return true;
	try {
		const url = new URL(value);
		return ['http:', 'https:'].includes(url.protocol) || 'Use an HTTP(S) URL.';
	} catch {
		return 'Use a valid HTTP(S) URL.';
	}
};

const validateAuthorUser: RelationshipFieldSingleValidation = (
	value,
	{ operation }
) => (operation !== 'create' || value ? true : 'Select a CMS user.');

export const Authors: CollectionConfig = {
	slug: 'authors',
	admin: { useAsTitle: 'name', defaultColumns: ['name', 'slug'] },
	access: {
		read: () => true,
		create: manageContent,
		update: ({ req }) =>
			hasCmsPermission(req.user?.role, 'manage-users') ||
			(hasCmsPermission(req.user?.role, 'manage-content') && req.user
				? { user: { equals: req.user.id } }
				: false),
		delete: manageUsers,
	},
	fields: [
		{
			name: 'user',
			type: 'relationship',
			relationTo: 'users',
			unique: true,
			defaultValue: ({ req }) => req.user?.id,
			validate: validateAuthorUser,
			access: {
				read: ({ req }) => hasCmsPermission(req.user?.role, 'manage-users'),
				update: ({ req }) => hasCmsPermission(req.user?.role, 'manage-users'),
			},
			hooks: {
				beforeValidate: [
					({ value, req }) =>
						hasCmsPermission(req.user?.role, 'manage-users')
							? value
							: req.user?.id,
				],
			},
		},
		{ name: 'name', type: 'text', required: true },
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
		{ name: 'avatar', type: 'upload', relationTo: 'media' },
		{ name: 'bio', type: 'textarea' },
		{ name: 'website', type: 'text', validate: httpUrl },
		{
			name: 'socialLinks',
			type: 'array',
			fields: [
				{ name: 'label', type: 'text', required: true },
				{ name: 'url', type: 'text', required: true, validate: httpUrl },
			],
		},
	],
};
