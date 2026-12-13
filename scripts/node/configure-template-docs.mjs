#!/usr/bin/env node
// Configure documentation integration in the prepared repository.
import {
	copyFileSync,
	existsSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('Project root is required');

const web = join(root, 'apps/web');
if (process.argv[3] === 'true') {
	const metaPath = join(web, 'content/docs/meta.json');
	const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
	meta.pages = meta.pages.filter((page) => page !== 'vendor');
	writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
	process.exit(0);
}
const docsDependencies = [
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

function edit(path, replacements) {
	const file = join(root, path);
	let text = readFileSync(file, 'utf8');
	for (const [before, after] of replacements) {
		if (!text.includes(before)) {
			throw new Error(
				`Expected documentation integration not found in ${path}`
			);
		}
		text = text.replace(before, after);
	}
	writeFileSync(file, text);
}

function removeSection(path, start, end) {
	const file = join(root, path);
	const text = readFileSync(file, 'utf8');
	const startIndex = text.indexOf(start);
	const endIndex = text.indexOf(end, startIndex + start.length);
	if (startIndex < 0 || endIndex < 0) {
		throw new Error(`Expected documentation section not found in ${path}`);
	}
	writeFileSync(file, text.slice(0, startIndex) + text.slice(endIndex));
}

if (existsSync(join(web, 'package.json'))) {
	const manifestPath = join(web, 'package.json');
	const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
	for (const field of ['dependencies', 'devDependencies']) {
		for (const dependency of docsDependencies)
			delete manifest[field]?.[dependency];
	}
	manifest.scripts.dev = 'NODE_ENV=development next dev --port=3000';
	manifest.scripts.typecheck = 'next typegen && tsc --noEmit';
	manifest.scripts.clean = manifest.scripts.clean.replace(' .source', '');
	delete manifest.scripts['docs:sync'];
	delete manifest.scripts['docs:invariants'];
	delete manifest.scripts.postinstall;
	writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

	const tsconfigPath = join(web, 'tsconfig.json');
	const tsconfig = JSON.parse(readFileSync(tsconfigPath, 'utf8'));
	delete tsconfig.compilerOptions.paths['collections/*'];
	tsconfig.compilerOptions.types = tsconfig.compilerOptions.types.filter(
		(type) => type !== 'mdx'
	);
	writeFileSync(tsconfigPath, `${JSON.stringify(tsconfig, null, 2)}\n`);

	edit('apps/web/next.config.mjs', [
		[
			"import { createMDX } from 'fumadocs-mdx/next';\n\nconst withMDX = createMDX();\n\n",
			'',
		],
		[
			`      // /docs README badges
      {
        protocol: 'https',
        hostname: 'raster.shields.io',
        port: '',
        pathname: '/badge/**',
      },
`,
			'',
		],
		['export default withMDX(config);', 'export default config;'],
	]);
	edit('apps/web/src/app/layout.tsx', [
		[
			"import { RootProvider } from 'fumadocs-ui/provider/next';",
			"import { ThemeProvider } from 'next-themes';",
		],
		[
			`          <RootProvider
            search={{
              enabled: true,
            }}
            theme={{
              themes: [...defaultThemes],
              defaultTheme: defaultTheme,
              forcedTheme: 'dark',
            }}
          >`,
			`          <ThemeProvider
            attribute="class"
            themes={[...defaultThemes]}
            defaultTheme={defaultTheme}
            forcedTheme="dark"
          >`,
		],
		['</RootProvider>', '</ThemeProvider>'],
	]);
	copyFileSync(
		join(root, 'scripts/bash/template/no-docs-home-layout.txt'),
		join(web, 'src/app/(home)/layout.tsx')
	);
	edit('apps/web/src/app/(home)/client.tsx', [
		[
			"import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';",
			"import { CodeBlock, registerCodeBlockLanguage } from '@md-oss/design-system/components/ui/aceternity/code-block';\nimport json from 'react-syntax-highlighter/dist/esm/languages/prism/json';",
		],
		["import Link from 'next/link';\n", ''],
		[
			'export default function HomePageClient()',
			"registerCodeBlockLanguage('json', json);\n\nexport default function HomePageClient()",
		],
		[
			`      <p>
        You can open{' '}
        <Link href="/docs" className="font-medium underline">
          /docs
        </Link>{' '}
        and see the documentation.
      </p>
`,
			'',
		],
		[
			`              <DynamicCodeBlock
                lang="json"
                codeblock={{
                  title: \`Health Check Result (Refetch count: \${refetchCount})\`,
                  allowCopy: true,
                  keepBackground: false,
                }}
                code={JSON.stringify(healthCheck.data || '', null, 2)}
              />`,
			`              <CodeBlock
                language="json"
                title={\`Health Check Result (Refetch count: \${refetchCount})\`}
                code={JSON.stringify(healthCheck.data || '', null, 2)}
              />`,
		],
	]);
	removeSection(
		'apps/web/src/proxy.ts',
		'const { rewrite: rewriteDocs }',
		'const authMiddleware ='
	);
	edit('apps/web/src/proxy.ts', [
		[
			"import { isMarkdownPreferred, rewritePath } from 'fumadocs-core/negotiation';\n",
			'',
		],
		["import { docsContentRoute, docsRoute } from '@/lib/shared';\n", ''],
		[
			`  if (pathname.startsWith(docsRoute)) {
    const response = runDocsMiddleware(request);

    if (response) {
      return response;
    }
  }

`,
			'',
		],
		[
			"  matcher: ['/dashboard/:path*', '/admin/:path*', `/docs:path*`],",
			"  matcher: ['/dashboard/:path*', '/admin/:path*'],",
		],
	]);
	edit('apps/web/src/lib/shared.ts', [
		[
			"export const docsRoute = '/docs';\nexport const docsImageRoute = '/og/docs';\nexport const docsContentRoute = '/llms.mdx/docs';\n",
			'',
		],
	]);
	edit('apps/web/src/app/global.css', [
		[
			'@import "fumadocs-ui/css/shadcn.css";\n@import "fumadocs-ui/css/preset.css";\n@import "fumadocs-openapi/css/preset.css";\n',
			'',
		],
		[
			'\n@plugin "@tailwindcss/typography" {\n\t/** Avoid conflicting with fumadocs Typography component */\n\tclassName: wysiwyg;\n}\n',
			'\n',
		],
	]);
	edit('apps/web/src/app/sitemap.ts', [
		["import { source } from '@/lib/source';\n", ''],
		["['', ...source.getPages().map((page) => page.url)]", "['']"],
	]);
	edit('apps/web/src/app/manifest.ts', [
		[
			`      {
        name: 'Documentation',
        short_name: 'Docs',
        description: 'Read the documentation',
        url: '/docs',
      },
`,
			'',
		],
	]);
	removeSection('apps/web/README.md', '## Docs Pipeline\n', '## Structure');
	edit('apps/web/README.md', [
		[
			'Next.js documentation and application frontend for the monorepo template.',
			'Next.js application frontend for the monorepo template.',
		],
		['- [Docs Pipeline](#docs-pipeline)\n', ''],
		[
			'This app combines a standard Next.js frontend with a Fumadocs-powered documentation site. It consumes shared packages from the monorepo, renders the docs under `content/docs`, and includes helper scripts for materializing external documentation into committed markdown files.',
			'This app is a Next.js frontend that consumes shared packages from the monorepo.',
		],
		['- `src/layouts` contains shared page and docs layout primitives.\n', ''],
		[
			'- `src/lib` contains app-level helpers and content source wiring.',
			'- `src/lib` contains app-level helpers.',
		],
		[
			'- `content/docs` stores the documentation content rendered by Fumadocs.\n- `scripts/materialize-external-docs.mjs` imports external markdown into the docs tree.\n- `source.config.ts` defines the Fumadocs content configuration.\n',
			'',
		],
	]);
	edit('apps/web/biome.json', [
		['      "!.source",\n      "!public/dependency-graphs",\n', ''],
	]);
	edit('deploy/docker/web.Dockerfile', [
		['# Note: git required for fumadocs plugin\n', ''],
	]);
}

if (existsSync(join(root, 'packages/api/src/auth/index.ts'))) {
	edit('packages/api/src/auth/index.ts', [
		['\topenAPI as openAPIPlugin,\n', ''],
		['\topenAPIPlugin({ disableDefaultReference: true }),\n', ''],
	]);
}

if (existsSync(join(root, 'apps/server/tests/app-proxy.test.ts'))) {
	removeSection(
		'apps/server/tests/app-proxy.test.ts',
		'\tconst authSchemaResponse =',
		'\tconst profile ='
	);
}

if (existsSync(join(root, 'apps/server/README.md'))) {
	edit('apps/server/README.md', [
		[
			'- `GET /api/auth/open-api/generate-schema` exposes the configured Better Auth\n  OpenAPI schema publicly; its standalone Scalar reference is disabled. The\n  web documentation renders it at `/docs/apps/server/auth-api-reference`.\n',
			'',
		],
	]);
}

edit('.gitignore', [['.source\n', '']]);
edit('.dockerignore', [['!apps/web/content/docs/**/*.md\n', '']]);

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
const workspacePath = join(root, 'pnpm-workspace.yaml');
let workspace = readFileSync(workspacePath, 'utf8');
for (const name of docsDependencies) {
	if (used.has(name)) continue;
	workspace = workspace
		.split('\n')
		.filter(
			(line) =>
				![`  ${name}:`, `  '${name}':`, `  "${name}":`].some((prefix) =>
					line.startsWith(prefix)
				)
		)
		.join('\n');
}
writeFileSync(workspacePath, workspace);
