import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const docsDependencies = [
	'@fuma-translate/react',
	'@fumadocs/cli',
	'@tailwindcss/typography',
	'@types/mdx',
	'fumadocs-core',
	'fumadocs-mdx',
	'fumadocs-openapi',
	'fumadocs-ui',
	'katex',
	'mermaid',
	'rehype-katex',
	'remark-directive',
	'remark-gfm',
	'remark-github-blockquote-alert',
	'remark-math',
];

const cmsDependencies = [
	'@payloadcms/db-postgres',
	'@payloadcms/next',
	'@payloadcms/richtext-lexical',
	'graphql',
	'payload',
];

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	const root = process.argv[2];
	if (!root) throw new Error('Project root is required');
	const candidates = [
		...(process.argv[3] === 'true' ? [] : docsDependencies),
		...(existsSync(join(root, 'apps/cms')) ? [] : cmsDependencies),
	];
	const manifests = [join(root, 'package.json')];
	for (const directory of ['apps', 'packages', 'vendor']) {
		const section = join(root, directory);
		if (!existsSync(section)) continue;
		for (const entry of readdirSync(section, { withFileTypes: true })) {
			const manifest = join(section, entry.name, 'package.json');
			if (entry.isDirectory() && existsSync(manifest)) manifests.push(manifest);
		}
	}
	const used = new Set();
	for (const manifest of manifests) {
		const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
		for (const field of [
			'dependencies',
			'devDependencies',
			'peerDependencies',
			'optionalDependencies',
		]) {
			for (const name of Object.keys(pkg[field] ?? {})) used.add(name);
		}
	}
	const unused = candidates.filter((name) => !used.has(name));
	const workspacePath = join(root, 'pnpm-workspace.yaml');
	const workspace = readFileSync(workspacePath, 'utf8')
		.split('\n')
		.filter(
			(line) =>
				!unused.some((name) =>
					[`  ${name}:`, `  '${name}':`, `  "${name}":`].some((prefix) =>
						line.startsWith(prefix)
					)
				)
		)
		.join('\n');
	writeFileSync(workspacePath, workspace);
}
