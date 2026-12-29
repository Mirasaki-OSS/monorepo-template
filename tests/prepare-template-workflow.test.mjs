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

function prepareFixture(
	preserveList,
	preserveDocs,
	verify,
	includeVendorDeps = false
) {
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
			'scripts/bash/template/prune-catalog.mjs',
			'scripts/bash/template/regenerate-lockfile.mjs',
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
			writeFileSync(
				stub,
				command === 'pnpm'
					? `#!/bin/sh
grep -q '"@payloadcms/richtext-lexical":' pnpm-workspace.yaml || { echo "CMS catalog pruned before pnpm $1" >&2; exit 1; }
grep -q 'fumadocs-ui:' pnpm-workspace.yaml || { echo "docs catalog pruned before pnpm $1" >&2; exit 1; }
printf '%s\\n' "$1" >> pnpm-calls
exit 0
`
					: '#!/bin/sh\nexit 0\n'
			);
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
				INCLUDE_VENDOR_DEPS: String(includeVendorDeps),
			},
			stdio: 'pipe',
		});
		assert.deepEqual(
			readFileSync(join(directory, 'pnpm-calls'), 'utf8').trim().split('\n'),
			['install']
		);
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
			'changesets-version.test.mjs',
			'release-lockfile.test.mjs',
			'release-registry.test.mjs',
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
	it('removes unused patches while retaining a patched transitive dependency', () => {
		const directory = mkdtempSync(join(tmpdir(), 'template-patch-test-'));
		try {
			for (const path of [
				'apps/app',
				'package-source',
				'patches',
				'test-bin',
			]) {
				mkdirSync(join(directory, path), { recursive: true });
			}
			const patch =
				'diff --git a/index.js b/index.js\n--- a/index.js\n+++ b/index.js\n@@ -1 +1 @@\n-export default 1;\n+export default 2;\n';
			writeFileSync(join(directory, 'patches/shared.patch'), patch);
			writeFileSync(join(directory, 'patches/unused.patch'), patch);
			writeFileSync(
				join(directory, 'package-source/package.json'),
				JSON.stringify({
					name: 'retained-patch',
					version: '1.0.0',
					scripts: {
						postinstall:
							"node -e \"require('node:fs').writeFileSync('postinstall-ran', '')\"",
					},
				})
			);
			writeFileSync(
				join(directory, 'package-source/index.js'),
				'export default 1;\n'
			);
			execFileSync(
				'npm',
				['pack', '--silent', '--pack-destination', directory],
				{
					cwd: join(directory, 'package-source'),
					stdio: 'pipe',
				}
			);
			writeFileSync(
				join(directory, 'package.json'),
				JSON.stringify({
					name: 'template-patch-test',
					private: true,
					packageManager: 'pnpm@12.31.0',
					scripts: {
						postinstall:
							"node -e \"require('node:fs').writeFileSync('postinstall-ran', '')\"",
					},
				})
			);
			writeFileSync(
				join(directory, 'apps/app/package.json'),
				JSON.stringify({
					name: 'test-app',
					version: '1.0.0',
					dependencies: {
						'retained-patch': 'file:../../retained-patch-1.0.0.tgz',
					},
				})
			);
			writeFileSync(
				join(directory, 'pnpm-workspace.yaml'),
				'packages:\n  - apps/*\npatchedDependencies:\n  "retained-patch@1.0.0": patches/shared.patch\n  "unused-a@^1.0.0": patches/shared.patch\n  "unused-b@>=1.0.0 <2.0.0": patches/unused.patch\n'
			);
			const probe = spawnSync('pnpm', ['--version'], { encoding: 'utf8' });
			if (probe.error?.code === 'ENOENT') {
				const shim = join(directory, 'test-bin/pnpm');
				writeFileSync(shim, '#!/bin/sh\nexec corepack pnpm "$@"\n');
				chmodSync(shim, 0o755);
			}
			const env = {
				...process.env,
				CI: 'true',
				COREPACK_ENABLE_NETWORK: '0',
				npm_config_offline: 'true',
				PATH: `${join(directory, 'test-bin')}:${process.env.PATH}`,
			};
			execFileSync(
				'pnpm',
				[
					'install',
					'--lockfile-only',
					'--offline',
					'--ignore-scripts',
					'--config.allowUnusedPatches=true',
				],
				{ cwd: directory, env, stdio: 'pipe' }
			);
			execFileSync(
				process.execPath,
				[join(root, 'scripts/bash/template/regenerate-lockfile.mjs')],
				{
					cwd: directory,
					env,
					stdio: 'pipe',
				}
			);
			const workspace = readFileSync(
				join(directory, 'pnpm-workspace.yaml'),
				'utf8'
			);
			assert.match(workspace, /retained-patch@1\.0\.0/);
			assert.doesNotMatch(workspace, /unused-[ab]@/);
			assert.ok(existsSync(join(directory, 'patches/shared.patch')));
			assert.equal(existsSync(join(directory, 'patches/unused.patch')), false);
			assert.equal(
				existsSync(
					join(
						directory,
						'apps/app/node_modules/retained-patch/postinstall-ran'
					)
				),
				false
			);
			assert.equal(existsSync(join(directory, 'postinstall-ran')), false);
			assert.match(
				readFileSync(join(directory, 'pnpm-lock.yaml'), 'utf8'),
				/retained-patch-1\.0\.0\.tgz\(patch_hash=/
			);
			execFileSync(
				'pnpm',
				[
					'install',
					'--lockfile-only',
					'--offline',
					'--ignore-scripts',
					'--frozen-lockfile',
				],
				{
					cwd: directory,
					env,
					stdio: 'pipe',
				}
			);
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it('surfaces unrelated pnpm errors without removing patches', () => {
		const directory = mkdtempSync(join(tmpdir(), 'template-pnpm-error-'));
		try {
			const pnpm = join(directory, 'pnpm');
			writeFileSync(
				pnpm,
				`#!/bin/sh
printf '%s\\n' "$1" >> calls
echo '{"level":"error","code":"ERR_PNPM_FETCH_404","message":"Package not found"}' >&2
exit 1
`
			);
			chmodSync(pnpm, 0o755);
			const result = spawnSync(
				process.execPath,
				[join(root, 'scripts/bash/template/regenerate-lockfile.mjs')],
				{
					cwd: directory,
					encoding: 'utf8',
					env: { ...process.env, PATH: `${directory}:${process.env.PATH}` },
				}
			);
			assert.notEqual(result.status, 0);
			assert.match(result.stderr, /Package not found/);
			assert.equal(readFileSync(join(directory, 'calls'), 'utf8'), 'install\n');
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it('removes only the template test runner when no root tests remain', () => {
		for (const script of [
			'turbo run test; tsx --test tests/*.test.mjs',
			'tsx --test tests/*.test.mjs && turbo run test',
			'tsx --test tests/*.test.mjs && exit && turbo run test',
			'tsx --test tests/prepare-template-workflow.test.mjs tests/workspace-packages.test.mjs && turbo run test',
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

	it('exposes an opt-in for automatic vendor dependencies', () => {
		assert.match(inputs, /include-vendor-deps:[\s\S]*?default: false/);
		assert.match(
			workflow,
			/INCLUDE_VENDOR_DEPS: \$\{\{ inputs\.include-vendor-deps \}\}/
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
				const workspace = readFileSync(
					join(directory, 'pnpm-workspace.yaml'),
					'utf8'
				);
				assert.match(workspace, /@payloadcms\/richtext-lexical/);
				if (docs) assert.match(workspace, /fumadocs-ui/);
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

	it('keeps catalogs available to pnpm when preparing the reported selection', () => {
		prepareFixture(
			'apps/server,apps/web,packages/api,packages/auth,packages/authz,packages/db,packages/email,packages/utils,vendor/config',
			false,
			(directory) => {
				const workspace = readFileSync(
					join(directory, 'pnpm-workspace.yaml'),
					'utf8'
				);
				assert.doesNotMatch(workspace, /@payloadcms|fumadocs/);
				assert.ok(existsSync(join(directory, 'apps/server')));
				assert.ok(existsSync(join(directory, 'apps/web')));
			}
		);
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
				'tests/changesets-version.test.mjs',
				'tests/release-lockfile.test.mjs',
				'tests/release-registry.test.mjs',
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
				'apps/web/scripts/materialize-external-docs.mjs',
				'apps/web/tests/server-api-reference.test.ts',
				'apps/web/tests/auth-api-reference.test.ts',
				'apps/web/src/lib/docs-navigation.ts',
				'apps/web/tests/docs-navigation.test.ts',
				'apps/web/content/docs/apps/server/auth-api-reference.mdx',
				'apps/web/src/components/mdx/auth-api-reference.tsx',
				'docs/index-frontmatter.yaml',
			]) {
				assert.ok(existsSync(join(directory, path)), path);
			}
			const webManifest = JSON.parse(
				readFileSync(join(directory, 'apps/web/package.json'))
			);
			assert.ok(!webManifest.scripts.postinstall);
			assert.doesNotMatch(webManifest.scripts.typecheck, /fumadocs-mdx/);
			assert.match(
				readFileSync(join(directory, 'apps/web/src/lib/source.ts'), 'utf8'),
				/fumadocs-mdx\/macro/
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

	it('preserves local package dependencies and only selected vendor packages by default', () => {
		const resolved = execFileSync(
			process.execPath,
			[
				'scripts/node/resolve-preserve-list.mjs',
				'--project-root=.',
				'--preserve-list=apps/server,vendor/config',
			],
			{ cwd: root, encoding: 'utf8' }
		)
			.trim()
			.split('\n');
		assert.ok(resolved.includes('packages/api'));
		assert.deepEqual(
			resolved.filter((path) => path.startsWith('vendor/')),
			['vendor/config']
		);
	});

	it('preserves both UI packages and their dependencies when opted in', () => {
		const resolved = execFileSync(
			process.execPath,
			[
				'scripts/node/resolve-preserve-list.mjs',
				'--project-root=.',
				'--preserve-list=apps/web',
				'--include-vendor-deps',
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

	it('uses published vendor dependencies by default and local ones when opted in', () => {
		for (const includeVendorDeps of [false, true]) {
			prepareFixture(
				'apps/server',
				false,
				(directory) => {
					assert.ok(existsSync(join(directory, 'packages/api')));
					assert.equal(
						existsSync(join(directory, 'packages/cache')),
						includeVendorDeps
					);
					const server = JSON.parse(
						readFileSync(join(directory, 'apps/server/package.json'), 'utf8')
					);
					if (includeVendorDeps) {
						assert.equal(server.dependencies['@example/cache'], 'workspace:^');
					} else {
						const cache = JSON.parse(
							readFileSync(join(root, 'vendor/cache/package.json'), 'utf8')
						);
						assert.equal(
							server.dependencies['@md-oss/cache'],
							`^${cache.version}`
						);
						assert.match(
							readFileSync(
								join(directory, 'apps/server/src/lib/redis.ts'),
								'utf8'
							),
							/@md-oss\/cache/
						);
						assert.match(
							readFileSync(
								join(directory, 'apps/server/tsconfig.json'),
								'utf8'
							),
							/@md-oss\/config/
						);
						const api = JSON.parse(
							readFileSync(join(directory, 'packages/api/package.json'), 'utf8')
						);
						assert.match(api.scripts.build, /md-oss-sync-package-exports/);
					}
				},
				includeVendorDeps
			);
		}
	});

	it('keeps individually selected vendor packages local without their vendor dependencies', () => {
		prepareFixture('apps/web,vendor/admin-ui', false, (directory) => {
			assert.ok(existsSync(join(directory, 'packages/admin-ui')));
			assert.equal(
				existsSync(join(directory, 'packages/design-system')),
				false
			);
			const web = JSON.parse(
				readFileSync(join(directory, 'apps/web/package.json'), 'utf8')
			);
			assert.equal(web.dependencies['@example/admin-ui'], 'workspace:^');
			assert.match(web.dependencies['@md-oss/design-system'], /^\^/);
		});
	});
});
