#!/usr/bin/env node
import {
	existsSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('Project root is required');
if (existsSync(join(root, 'apps/cms'))) process.exit(0);

const readmePath = join(root, 'README.md');
const readme = readFileSync(readmePath, 'utf8');
const cmsNote =
	'Select `apps-cms` to include the optional [Payload CMS](./apps/cms/README.md), web app, and public blog.\n\n';
if (!readme.includes(cmsNote))
	throw new Error('Expected CMS README note not found');
writeFileSync(readmePath, readme.replace(cmsNote, ''));

const web = join(root, 'apps/web');
if (existsSync(web)) {
	rmSync(join(web, 'src/app/(home)/blog'), { recursive: true, force: true });
	rmSync(join(web, 'src/lib/cms-blog.ts'), { force: true });
	rmSync(join(web, 'tests/cms-blog.test.ts'), { force: true });
	const manifestPath = join(web, 'package.json');
	const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
	delete manifest.dependencies['@payloadcms/richtext-lexical'];
	writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

	const layoutPath = join(web, 'src/app/(home)/layout.tsx');
	let layout = readFileSync(layoutPath, 'utf8');
	const docsLink = `        {
          icon: <BookIcon />,
          text: 'Blog',
          url: '/blog',
          on: 'all',
          type: 'main',
          active: 'nested-url',
        },
`;
	const simpleLink = '          <Link href="/blog">Blog</Link>\n';
	if (!layout.includes(docsLink) && !layout.includes(simpleLink)) {
		throw new Error('Expected blog navigation not found');
	}
	layout = layout.replace(docsLink, '').replace(simpleLink, '');
	writeFileSync(layoutPath, layout);
}

for (const path of ['.gitignore', '.dockerignore']) {
	const file = join(root, path);
	const text = readFileSync(file, 'utf8');
	if (!text.includes('apps/cms/media/\n'))
		throw new Error(`Expected CMS media exclusion not found in ${path}`);
	writeFileSync(file, text.replace('apps/cms/media/\n', ''));
}

const envPath = join(root, '.env.example');
const env = readFileSync(envPath, 'utf8');
const cmsSection =
	/# ---------------------------------- Optional Payload CMS ---------------------------------- #[\s\S]*?(?=# ---------------------------------- Redis)/;
if (!cmsSection.test(env))
	throw new Error('Expected CMS environment section not found');
writeFileSync(envPath, env.replace(cmsSection, ''));

const turboPath = join(root, 'turbo.json');
const turbo = JSON.parse(readFileSync(turboPath, 'utf8'));
turbo.globalPassThroughEnv = turbo.globalPassThroughEnv.filter(
	(name) =>
		![
			'CMS_DATABASE_URL',
			'CMS_API_URL',
			'CMS_PUBLIC_URL',
			'CMS_MEDIA_DIR',
			'PAYLOAD_SECRET',
		].includes(name)
);
writeFileSync(turboPath, `${JSON.stringify(turbo, null, '\t')}\n`);

const used = new Set();
for (const directory of ['apps', 'packages', 'vendor']) {
	const section = join(root, directory);
	if (!existsSync(section)) continue;
	for (const entry of readdirSync(section, { withFileTypes: true })) {
		const path = join(section, entry.name, 'package.json');
		if (!entry.isDirectory() || !existsSync(path)) continue;
		const manifest = JSON.parse(readFileSync(path, 'utf8'));
		for (const field of [
			'dependencies',
			'devDependencies',
			'peerDependencies',
			'optionalDependencies',
		]) {
			for (const name of Object.keys(manifest[field] ?? {})) used.add(name);
		}
	}
}
const unused = [
	'@payloadcms/db-postgres',
	'@payloadcms/next',
	'@payloadcms/richtext-lexical',
	'graphql',
	'payload',
].filter((name) => !used.has(name));
const workspacePath = join(root, 'pnpm-workspace.yaml');
const workspace = readFileSync(workspacePath, 'utf8')
	.split('\n')
	.filter(
		(line) =>
			!unused.some((name) =>
				[`  ${name}:`, `  "${name}":`, `  '${name}':`].some((prefix) =>
					line.startsWith(prefix)
				)
			)
	)
	.join('\n');
writeFileSync(workspacePath, workspace);
