import type { CollectionConfig } from 'payload';
import { manageContent } from '../access';

function taxonomy(slug: 'tags' | 'categories'): CollectionConfig {
	return {
		slug,
		admin: { useAsTitle: 'name' },
		access: {
			read: () => true,
			create: manageContent,
			update: manageContent,
			delete: manageContent,
		},
		fields: [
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
		],
	};
}

export const Tags = taxonomy('tags');
export const Categories = taxonomy('categories');
