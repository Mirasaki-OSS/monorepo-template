import { authzRoleEnum } from '@md-oss/authz';
import {
	cursorPaginationOptionsSchema,
	cursorPaginationOutputSchema,
	paginationOptionsSchema,
	paginationOutputSchema,
} from '@md-oss/database';
import {
	publicUserViewSchema,
	userClientMetadataSchema,
	userClientReadOnlyMetadataSchema,
	userServerMetadataSchema,
	userViewSchema,
} from '@md-oss/db/zod';
import { z } from 'zod/v4';
import { createFilterSchemas } from '../../lib/filters';
import {
	deleteUserInputSchema,
	deleteUserOutputSchema,
	updateUserInputSchema,
} from './@me/schema';

export const adminUpdateUserInputSchema = z
	.object({
		...updateUserInputSchema.shape,
		username: z.string().trim().min(3).max(32).nullable().optional(),
		roles: z.array(authzRoleEnum).min(1).max(10).optional(),
		banned: z.boolean().optional(),
		banReason: z.string().trim().max(500).nullable().optional(),
		banExpiresAt: z.date().nullable().optional(),
		clientMetadata: userClientMetadataSchema.nullable().optional(),
		clientReadonlyMetadata: userClientReadOnlyMetadataSchema
			.nullable()
			.optional(),
		serverMetadata: userServerMetadataSchema.nullable().optional(),
	})
	.refine((input) => Object.keys(input).length > 0, {
		message: 'At least one field must be provided',
	});

export const userListSortIds = [
	'createdAt',
	'updatedAt',
	'id',
	'name',
	'email',
	'username',
	'displayUsername',
	'status',
	'authMethods',
	'query',
] as const;

export const userListSortItemSchema = z.object({
	id: z.enum(userListSortIds),
	desc: z.boolean(),
});

export const userFilterIds = [
	'query',
	'email',
	'id',
	'roles',
	'permissions',
	'authMethods',
	'lastSeenAt',
	'createdAt',
	'status',
] as const;

const userFilterSchemas = createFilterSchemas({
	ids: userFilterIds,
});

export const userFilterIdSchema = userFilterSchemas.idSchema;
export const userFilterItemSchema = userFilterSchemas.itemSchema;
export const userFilterJoinOperatorSchema =
	userFilterSchemas.joinOperatorSchema;

const publicUserFilterSchemas = createFilterSchemas({
	ids: ['query', 'status'] as const,
});

export const publicUserFilterIdSchema = publicUserFilterSchemas.idSchema;
export const publicUserFilterItemSchema = publicUserFilterSchemas.itemSchema;
export const publicUserFilterJoinOperatorSchema =
	publicUserFilterSchemas.joinOperatorSchema;

export const getUserByIdInputSchema = z.object({
	id: z.string().min(1),
});

export const listPublicUsersViewInputSchema =
	cursorPaginationOptionsSchema.extend({
		filters: z.array(publicUserFilterItemSchema).default([]),
		joinOperator: publicUserFilterJoinOperatorSchema,
		sorting: z.array(userListSortItemSchema).default([]),
	});

export const listPublicUsersViewOutputSchema =
	cursorPaginationOutputSchema(publicUserViewSchema);

export const listUsersInputSchema = z.object({
	pagination: paginationOptionsSchema,
	filters: z.array(userFilterItemSchema).default([]),
	sorting: z.array(userListSortItemSchema).default([]),
	joinOperator: userFilterJoinOperatorSchema,
});

export const listUsersDefinitionsSchema = z.object({
	sorting: z.object({
		sortableColumns: z.array(z.enum(userListSortIds)),
		defaultSorting: z.array(userListSortItemSchema),
	}),
	filtering: z.object({
		filterableColumns: z.array(userFilterIdSchema),
		joinOperators: z.array(userFilterJoinOperatorSchema),
	}),
});

export const listUsersDefinitions = {
	sorting: {
		sortableColumns: [...userListSortIds],
		defaultSorting: [{ id: 'createdAt', desc: true }] as const,
	},
	filtering: {
		filterableColumns: [...userFilterIds],
		joinOperators: ['and', 'or'] as const,
	},
} satisfies z.infer<typeof listUsersDefinitionsSchema>;

export const listUsersOutputSchema = paginationOutputSchema(
	userViewSchema
).extend({
	definitions: listUsersDefinitionsSchema,
});

export const updateUserByIdInputSchema = z.object({
	id: z.string().min(1),
	data: adminUpdateUserInputSchema,
});

export const deleteUserByIdInputSchema = deleteUserInputSchema.extend({
	id: z.string().min(1),
});

export const deleteUserByIdOutputSchema = deleteUserOutputSchema.extend({});

export const countUsersOutputSchema = z.object({
	count: z.number().int().nonnegative(),
});

export type UserListSortItem = z.infer<typeof userListSortItemSchema>;

export type GetUserByIdInput = z.infer<typeof getUserByIdInputSchema>;
export type ListPublicUsersViewInput = z.infer<
	typeof listPublicUsersViewInputSchema
>;
export type ListPublicUsersViewOutput = z.infer<
	typeof listPublicUsersViewOutputSchema
>;
export type ListUsersInput = z.infer<typeof listUsersInputSchema>;
export type ListUsersDefinitions = z.infer<typeof listUsersDefinitionsSchema>;
export type ListUsersOutput = z.infer<typeof listUsersOutputSchema>;
export type UpdateUserByIdInput = z.infer<typeof updateUserByIdInputSchema>;
export type DeleteUserByIdInput = z.infer<typeof deleteUserByIdInputSchema>;
export type DeleteUserByIdOutput = z.infer<typeof deleteUserByIdOutputSchema>;

export type CountUsersOutput = z.infer<typeof countUsersOutputSchema>;
