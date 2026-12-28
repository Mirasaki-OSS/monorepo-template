import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { LinkFeature, lexicalEditor } from '@payloadcms/richtext-lexical';
import { buildConfig } from 'payload';
import sharp from 'sharp';
import { Authors } from './collections/authors';
import { Media } from './collections/media';
import { Posts } from './collections/posts';
import { Categories, Tags } from './collections/taxonomies';
import { Users } from './collections/users';

const directory = path.dirname(fileURLToPath(import.meta.url));
const databaseUrl = process.env.CMS_DATABASE_URL;
const secret = process.env.PAYLOAD_SECRET;

if (!databaseUrl) throw new Error('CMS_DATABASE_URL is required');

if (!secret || secret.length < 32) {
	throw new Error('PAYLOAD_SECRET must contain at least 32 characters');
}

export default buildConfig({
	admin: {
		user: Users.slug,
		importMap: { baseDir: directory },
	},
	collections: [Users, Media, Authors, Categories, Tags, Posts],
	editor: lexicalEditor({
		features: ({ defaultFeatures }) => [
			...defaultFeatures.filter(
				(feature) => !['relationship', 'link'].includes(feature.key)
			),
			LinkFeature({ enabledCollections: [] }),
		],
	}),
	secret,
	db: postgresAdapter({
		pool: { connectionString: databaseUrl },
		push: false,
	}),
	sharp,
	typescript: { outputFile: path.join(directory, 'payload-types.ts') },
});
