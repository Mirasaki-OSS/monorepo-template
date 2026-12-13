import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
	chmodSync,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const workflow = readFileSync(
	new URL('../.github/workflows/prepare-template.yaml', import.meta.url),
	'utf8'
);
const inputs = workflow
	.split('# GEN:START:INPUTS\n')[1]
	.split('      # GEN:END:INPUTS')[0];
const step = workflow
	.split('# GEN:START:PRESERVE-STEP\n')[1]
	.split('      # GEN:END:PRESERVE-STEP')[0]
	.split('        run: |\n')[1]
	.split('\n')
	.map((line) => line.replace(/^ {10}/, ''))
	.join('\n');

function preserveList(selected, extra = '') {
	const script = step.replace(/\$\{\{ inputs\.([\w-]+) \}\}/g, (_, key) =>
		selected.includes(key) ? 'true' : 'false'
	);
	const directory = mkdtempSync(join(tmpdir(), 'prepare-template-test-'));
	const output = join(directory, 'output');
	try {
		const result = spawnSync('bash', ['-e'], {
			input: script,
			encoding: 'utf8',
			env: {
				...process.env,
				EXTRA_WORKSPACES: extra,
				GITHUB_OUTPUT: output,
			},
		});
		assert.equal(result.status, 0, result.stderr);
		return readFileSync(output, 'utf8')
			.trim()
			.replace(/^list=/, '');
	} finally {
		rmSync(output, { force: true });
		rmdirSync(directory);
	}
}

function prepareFixture(preserveList, preserveDocs, verify) {
	const directory = mkdtempSync(join(tmpdir(), 'prepare-template-repo-'));
	try {
		const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root })
			.toString()
			.split('\0')
			.filter(Boolean);
		for (const file of [
			...tracked,
			'scripts/node/configure-template-docs.mjs',
			'scripts/node/configure-template-cms.mjs',
			'scripts/bash/template/no-docs-home-layout.txt',
			'apps/cms/README.md',
			'apps/cms/src/collections/users.ts',
			'apps/cms/src/collections/authors.ts',
			'apps/cms/src/collections/taxonomies.ts',
			'apps/cms/src/app/(payload)/admin/importMap.js',
			'apps/cms/src/migrations/index.ts',
			'apps/cms/src/migrations/20261213_143512_initial.ts',
			'apps/cms/src/migrations/20261213_143512_initial.json',
			'apps/cms/src/migrations/20261213_154516_blog_upgrade.ts',
			'apps/cms/src/migrations/20261213_154516_blog_upgrade.json',
			'apps/cms/src/payload-types.ts',
			'apps/web/src/app/(home)/blog/page.tsx',
			'apps/web/src/app/(home)/blog/[slug]/page.tsx',
			'apps/web/src/app/(home)/blog/_components.tsx',
			'apps/web/src/app/(home)/blog/authors/[slug]/page.tsx',
			'apps/web/src/app/(home)/blog/feed.ts',
			'apps/web/src/app/(home)/blog/feed.xml/route.ts',
			'apps/web/src/lib/cms-blog.ts',
			'apps/web/tests/cms-blog.test.ts',
			'apps/web/src/lib/docs-navigation.ts',
			'apps/web/tests/docs-navigation.test.ts',
			'deploy/docker/cms.Dockerfile',
			'tests/workspace-packages.test.mjs',
			'apps/web/tests/server-api-reference.test.ts',
			'apps/web/tests/auth-api-reference.test.ts',
			'apps/server/docs/auth-api-reference.mdx',
			'apps/web/content/docs/apps/server/auth-api-reference.mdx',
			'apps/web/src/components/mdx/auth-api-data.ts',
			'apps/web/src/components/mdx/auth-api-reference.tsx',
		]) {
			const source = join(root, file);
			if (!existsSync(source)) continue;
			const destination = join(directory, file);
			mkdirSync(dirname(destination), { recursive: true });
			copyFileSync(source, destination);
			if (file.endsWith('.sh')) chmodSync(destination, 0o755);
		}
		const bin = join(directory, 'test-bin');
		mkdirSync(bin);
		for (const command of ['pnpm', 'npx']) {
			const stub = join(bin, command);
			writeFileSync(stub, '#!/bin/sh\nexit 0\n');
			chmodSync(stub, 0o755);
		}
		const unrelatedRoute = join(
			directory,
			'apps/web/src/app/(api)/api/health/route.ts'
		);
		mkdirSync(dirname(unrelatedRoute), { recursive: true });
		writeFileSync(unrelatedRoute, 'export const GET = () => new Response();\n');
		execFileSync('bash', ['scripts/bash/template/prepare.sh'], {
			cwd: directory,
			encoding: 'utf8',
			env: {
				...process.env,
				PATH: `${bin}:${process.env.PATH}`,
				REPO_OWNER: 'example',
				REPO_NAME: 'project',
				PRESERVE_LIST: preserveList,
				PRESERVE_DOCS: String(preserveDocs),
			},
			stdio: 'pipe',
		});
		verify(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

function cleanupTestScript(testScript, retainRootTest = false) {
	const directory = mkdtempSync(join(tmpdir(), 'template-cleanup-test-'));
	try {
		for (const path of [
			'.github',
			'scripts/bash/template',
			'test-bin',
			'tests',
		]) {
			mkdirSync(join(directory, path), { recursive: true });
		}
		for (const file of [
			'scripts/bash/lib.sh',
			'scripts/bash/template/cleanup.sh',
		]) {
			copyFileSync(join(root, file), join(directory, file));
		}
		copyFileSync(
			join(root, '.github/.template-ignore'),
			join(directory, '.github/.template-ignore')
		);
		writeFileSync(
			join(directory, 'package.json'),
			JSON.stringify({ scripts: { test: testScript } })
		);
		for (const file of [
			'prepare-template-workflow.test.mjs',
			'workspace-packages.test.mjs',
		]) {
			writeFileSync(join(directory, 'tests', file), '');
		}
		if (retainRootTest) {
			writeFileSync(join(directory, 'tests/retained.test.mjs'), '');
		}
		const npx = join(directory, 'test-bin/npx');
		writeFileSync(npx, '#!/bin/sh\nexit 0\n');
		chmodSync(npx, 0o755);
		execFileSync('bash', ['scripts/bash/template/cleanup.sh'], {
			cwd: directory,
			env: {
				...process.env,
				PATH: `${join(directory, 'test-bin')}:${process.env.PATH}`,
			},
			stdio: 'pipe',
		});
		return JSON.parse(readFileSync(join(directory, 'package.json'))).scripts
			.test;
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

describe('prepare-template workflow', () => {
	it('removes only the template test runner when no root tests remain', () => {
		for (const script of [
			'turbo run test; tsx --test tests/*.test.mjs',
			'tsx --test tests/*.test.mjs && turbo run test',
			'tsx --test tests/*.test.mjs && exit && turbo run test',
		]) {
			assert.equal(cleanupTestScript(script), 'turbo run test');
		}
		const customScript = 'tsx --test tests/*.test.mjs && npm run custom';
		assert.equal(cleanupTestScript(customScript), customScript);
		assert.equal(
			cleanupTestScript('tsx --test tests/*.test.mjs && turbo run test', true),
			'tsx --test tests/*.test.mjs && turbo run test'
		);
	});

	it('exposes both UI packages within the dispatch input limit', () => {
		assert.ok(inputs.includes('      vendor-admin-ui:'));
		assert.ok(inputs.includes('      vendor-auth-ui:'));
		assert.ok((inputs.match(/^ {6}[\w-]+:$/gm) ?? []).length <= 25);
		assert.equal(
			preserveList(['vendor-admin-ui', 'vendor-auth-ui']),
			'vendor/admin-ui,vendor/auth-ui'
		);
	});

	it('accepts overflow selections without preserving them by default', () => {
		assert.match(inputs, /preserve-extra:[\s\S]*?default: ""/);
		assert.equal(preserveList(['apps-cli']), 'apps/cli');
		assert.equal(
			preserveList(
				['apps-cli'],
				'vendor/object-storage, vendor/security, vendor/serdes'
			),
			'apps/cli,vendor/object-storage,vendor/security,vendor/serdes'
		);
		assert.equal(
			preserveList(['apps-cli'], 'vendor/security;ignored'),
			'apps/cli'
		);
	});

	it('makes documentation an independent opt-in that includes the web app', () => {
		assert.match(inputs, /preserve-docs:[\s\S]*?default: false/);
		assert.match(workflow, /PRESERVE_DOCS: \$\{\{ inputs\.preserve-docs \}\}/);
		const resolved = execFileSync(
			process.execPath,
			[
				'scripts/node/resolve-preserve-list.mjs',
				'--project-root=.',
				'--preserve-list=apps/cli',
				'--preserve-docs',
			],
			{ cwd: root, encoding: 'utf8' }
		);
		assert.match(resolved, /^apps\/web$/m);
		assert.match(resolved, /^apps\/server$/m);
	});

	it('preserves CMS and its blog with or without documentation', () => {
		assert.match(inputs, /apps-cms:[\s\S]*?default: false/);
		for (const docs of [false, true]) {
			prepareFixture('apps/cms', docs, (directory) => {
				for (const path of [
					'apps/cms',
					'apps/web',
					'apps/server',
					'apps/web/src/app/(home)/blog',
					'deploy/docker/cms.Dockerfile',
				]) {
					assert.ok(existsSync(join(directory, path)), path);
				}
				assert.match(
					readFileSync(
						join(directory, 'apps/web/src/app/(home)/layout.tsx'),
						'utf8'
					),
					/\/blog/
				);
			});
		}
	});

	it('removes CMS integration when web is selected without CMS', () => {
		for (const docs of [false, true]) {
			prepareFixture('apps/web', docs, (directory) => {
				for (const path of [
					'apps/cms',
					'apps/web/src/app/(home)/blog',
					'apps/web/src/lib/cms-blog.ts',
					'apps/web/tests/cms-blog.test.ts',
					'deploy/docker/cms.Dockerfile',
				]) {
					assert.equal(existsSync(join(directory, path)), false, path);
				}
				for (const path of [
					'apps/web/src/app/(home)/layout.tsx',
					'.env.example',
					'turbo.json',
					'deploy/compose/compose.prod-base.yaml',
					'deploy/compose/compose.prod-isolated.yaml',
					'deploy/compose/compose.prod-external.yaml',
				]) {
					assert.doesNotMatch(
						readFileSync(join(directory, path), 'utf8'),
						/\/blog|CMS_|PAYLOAD_SECRET|cms-migrate|cms_media| {2}cms:/,
						path
					);
				}
				const manifest = JSON.parse(
					readFileSync(join(directory, 'apps/web/package.json'), 'utf8')
				);
				assert.ok(!manifest.dependencies['@payloadcms/richtext-lexical']);
				assert.doesNotMatch(
					readFileSync(join(directory, 'pnpm-workspace.yaml'), 'utf8'),
					/@payloadcms|^\s+payload:/m
				);
			});
		}
	});

	it('removes documentation integration when preserving web without docs', () => {
		prepareFixture('apps/web', false, (directory) => {
			for (const path of [
				'apps/web/content/docs',
				'apps/web/src/app/docs',
				'apps/web/src/app/(api)/api/search',
				'apps/web/src/layouts/docs',
				'apps/web/src/layouts/notebook',
				'apps/web/src/lib/docs-navigation.ts',
				'apps/web/tests/docs-navigation.test.ts',
				'apps/web/source.config.ts',
				'apps/web/scripts/materialize-external-docs.mjs',
				'apps/web/tests/server-api-reference.test.ts',
				'apps/web/tests/auth-api-reference.test.ts',
				'apps/web/public/dependency-graphs',
				'apps/web/docs',
				'packages/design-system/docs',
				'docs',
				'tests/prepare-template-workflow.test.mjs',
				'tests/workspace-packages.test.mjs',
			]) {
				assert.equal(existsSync(join(directory, path)), false, path);
			}
			const manifest = JSON.parse(
				readFileSync(join(directory, 'apps/web/package.json'))
			);
			assert.ok(!manifest.dependencies['fumadocs-ui']);
			assert.ok(!manifest.dependencies['fumadocs-openapi']);
			assert.ok(!manifest.devDependencies['@fumadocs/cli']);
			assert.ok(!manifest.scripts.postinstall);
			assert.ok(!manifest.scripts['docs:sync']);
			assert.match(manifest.scripts.typecheck, /^next typegen/);
			const rootManifest = JSON.parse(
				readFileSync(join(directory, 'package.json'))
			);
			assert.equal(rootManifest.scripts.test, 'turbo run test');
			assert.ok(
				existsSync(
					join(directory, 'apps/web/src/app/(api)/api/health/route.ts')
				)
			);
			for (const path of [
				'apps/web/src/app/layout.tsx',
				'apps/web/src/app/(home)/layout.tsx',
				'apps/web/src/app/(home)/client.tsx',
				'apps/web/src/proxy.ts',
				'apps/web/src/app/global.css',
				'apps/web/next.config.mjs',
				'apps/web/tsconfig.json',
				'apps/web/README.md',
				'pnpm-workspace.yaml',
			]) {
				assert.doesNotMatch(
					readFileSync(join(directory, path), 'utf8'),
					/fumadocs|collections\/\*|docs:sync/i,
					path
				);
			}
		});
	});

	it('removes documentation metadata even when the web app is not selected', () => {
		prepareFixture('apps/cli', false, (directory) => {
			assert.equal(existsSync(join(directory, 'apps/web')), false);
			assert.equal(existsSync(join(directory, 'apps/cli/docs')), false);
			assert.equal(existsSync(join(directory, 'docs')), false);
			const workspace = readFileSync(
				join(directory, 'pnpm-workspace.yaml'),
				'utf8'
			);
			assert.doesNotMatch(workspace, /fumadocs|@types\/mdx/);
		});
	});

	it('removes the authentication reference when docs are disabled', () => {
		prepareFixture('apps/server', false, (directory) => {
			assert.doesNotMatch(
				readFileSync(join(directory, 'packages/api/src/auth/index.ts'), 'utf8'),
				/openAPIPlugin/
			);
			for (const path of [
				'apps/server/tests/app-proxy.test.ts',
				'apps/server/README.md',
			]) {
				assert.doesNotMatch(
					readFileSync(join(directory, path), 'utf8'),
					/open-api\/generate-schema/
				);
			}
		});
	});

	it('preserves and refreshes the documentation pipeline when selected alone', () => {
		prepareFixture('apps/cli', true, (directory) => {
			for (const path of [
				'apps/web/src/app/docs/[[...slug]]/page.tsx',
				'apps/web/src/app/(api)/api/search/route.ts',
				'apps/web/content/docs/guides/getting-started.mdx',
				'apps/web/content/docs/packages/design-system/index.mdx',
				'apps/web/scripts/materialize-external-docs.mjs',
				'apps/web/tests/server-api-reference.test.ts',
				'apps/web/tests/auth-api-reference.test.ts',
				'apps/web/src/lib/docs-navigation.ts',
				'apps/web/tests/docs-navigation.test.ts',
				'apps/web/content/docs/apps/server/auth-api-reference.mdx',
				'apps/web/src/components/mdx/auth-api-reference.tsx',
				'packages/design-system/docs/meta.json',
				'docs/index-frontmatter.yaml',
			]) {
				assert.ok(existsSync(join(directory, path)), path);
			}
			const webManifest = JSON.parse(
				readFileSync(join(directory, 'apps/web/package.json'))
			);
			assert.match(
				readFileSync(join(directory, 'packages/api/src/auth/index.ts'), 'utf8'),
				/openAPIPlugin/
			);
			assert.match(
				webManifest.scripts['docs:sync'],
				/biome format --write content\/docs/
			);
			const meta = JSON.parse(
				readFileSync(join(directory, 'apps/web/content/docs/meta.json'))
			);
			assert.ok(!meta.pages.includes('vendor'));
			assert.equal(
				existsSync(
					join(directory, 'apps/web/content/docs/vendor/design-system')
				),
				false
			);
			execFileSync(process.execPath, ['scripts/docs-invariants.mjs'], {
				cwd: join(directory, 'apps/web'),
				stdio: 'pipe',
			});
		});
	});

	it('preserves both UI packages and their dependencies with the web app', () => {
		const resolved = execFileSync(
			process.execPath,
			[
				'scripts/node/resolve-preserve-list.mjs',
				'--project-root=.',
				'--preserve-list=apps/web',
			],
			{ cwd: root, encoding: 'utf8' }
		)
			.trim()
			.split('\n');
		for (const workspace of [
			'vendor/admin-ui',
			'vendor/auth-ui',
			'vendor/design-system',
			'vendor/common',
		]) {
			assert.ok(resolved.includes(workspace), `${workspace} was not preserved`);
		}
	});
});
