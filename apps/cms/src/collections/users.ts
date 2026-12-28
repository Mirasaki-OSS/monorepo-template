import type { CollectionConfig } from 'payload';
import { manageUserRole, manageUsers } from '../access';

export const Users: CollectionConfig = {
	slug: 'users',
	auth: true,
	admin: { useAsTitle: 'email' },
	access: {
		admin: ({ req }) =>
			req.user?.role === 'cms-admin' || req.user?.role === 'cms-editor',
		create: manageUsers,
		read: manageUsers,
		update: manageUsers,
		delete: manageUsers,
	},
	fields: [
		{
			name: 'role',
			type: 'select',
			required: true,
			defaultValue: ({ req }) => (req.user ? 'cms-editor' : 'cms-admin'),
			options: [
				{ label: 'CMS admin', value: 'cms-admin' },
				{ label: 'CMS editor', value: 'cms-editor' },
			],
			access: { create: manageUserRole, update: manageUserRole },
		},
	],
};
