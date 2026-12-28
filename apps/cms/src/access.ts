import type { Access, FieldAccess } from 'payload';

export type CmsRole = 'cms-admin' | 'cms-editor';
export type CmsPermission = 'manage-content' | 'manage-users';

const permissions: Record<CmsRole, readonly CmsPermission[]> = {
	'cms-admin': ['manage-content', 'manage-users'],
	'cms-editor': ['manage-content'],
};

export function hasCmsPermission(role: unknown, permission: CmsPermission) {
	return (
		typeof role === 'string' &&
		Object.hasOwn(permissions, role) &&
		permissions[role as CmsRole].includes(permission)
	);
}

export const manageContent: Access = ({ req }) =>
	hasCmsPermission(req.user?.role, 'manage-content');

export const manageUsers: Access = ({ req }) =>
	hasCmsPermission(req.user?.role, 'manage-users');

export const manageUserRole: FieldAccess = ({ req }) =>
	hasCmsPermission(req.user?.role, 'manage-users');

export const readPublishedPosts: Access = ({ req }) =>
	hasCmsPermission(req.user?.role, 'manage-content') || {
		_status: { equals: 'published' },
	};
