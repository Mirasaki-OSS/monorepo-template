import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const workflow = readFileSync(
	join(root, '.github/workflows/release.yaml'),
	'utf8'
);
const scripts = JSON.parse(
	readFileSync(join(root, 'package.json'), 'utf8')
).scripts;

test('release uses the setup-node npm config with scoped GitHub authentication', () => {
	const directory = mkdtempSync(join(tmpdir(), 'release-npmrc-test-'));
	try {
		const config = join(directory, 'npmrc');
		const command = workflow.match(
			/run: \|\n( {10}cat << 'EOF'[\s\S]*?\n {10}EOF)/
		);
		assert.ok(command);
		execFileSync('bash', ['-c', command[1].replace(/^ {10}/gm, '')], {
			env: { ...process.env, NPM_CONFIG_USERCONFIG: config },
		});
		const content = readFileSync(config, 'utf8');
		assert.match(
			content,
			/\/\/npm\.pkg\.github\.com\/:_authToken=\$\{NODE_AUTH_TOKEN\}/
		);
		assert.match(
			content,
			/@mirasaki-oss:registry=https:\/\/npm\.pkg\.github\.com\//
		);
		assert.match(content, /@md-oss:registry=https:\/\/registry\.npmjs\.org\//);
		assert.match(
			content,
			/(?:^|\n)\s*registry=https:\/\/registry\.npmjs\.org\//
		);
		const getRegistry = (name) =>
			execFileSync('npm', ['config', 'get', name], {
				encoding: 'utf8',
				env: {
					...process.env,
					NPM_CONFIG_USERCONFIG: config,
					NODE_AUTH_TOKEN: 'test-token',
				},
			}).trim();
		assert.equal(
			getRegistry('@mirasaki-oss:registry'),
			'https://npm.pkg.github.com/'
		);
		assert.equal(getRegistry('registry'), 'https://registry.npmjs.org/');
		assert.match(workflow, /publish-script: pnpm publish:github/);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('npm publishing retries after successful release runs without changesets', () => {
	const npmWorkflow = readFileSync(
		join(root, '.github/workflows/publish-npm.yaml'),
		'utf8'
	);
	for (const content of [workflow, npmWorkflow]) {
		assert.match(content, /uses: changesets\/action@v2\.2\.0/);
	}
	assert.match(
		workflow,
		/has-changesets: \$\{\{ steps\.changesets\.outputs\.has-changesets \}\}/
	);
	assert.match(
		workflow,
		/if: needs\.release\.outputs\.has-changesets == 'false'/
	);
	assert.match(npmWorkflow, /publish-script: pnpm publish:ci/);
	assert.match(npmWorkflow, /create-github-releases: false/);
	assert.match(npmWorkflow, /push-git-tags: false/);
});

test('GitHub publish overrides only vendor package registries after preparation', () => {
	const directory = mkdtempSync(join(tmpdir(), 'release-registry-test-'));
	try {
		writeFileSync(
			join(directory, 'pnpm-workspace.yaml'),
			'packages:\n  - vendor/*\n  - packages/*\n'
		);
		writeFileSync(
			join(directory, 'package.json'),
			JSON.stringify({
				name: 'fixture',
				private: true,
				packageManager: 'pnpm@12.31.0',
			})
		);
		for (const path of ['vendor/one', 'vendor/two', 'packages/private']) {
			mkdirSync(join(directory, path), { recursive: true });
			writeFileSync(
				join(directory, path, 'package.json'),
				JSON.stringify({
					name: `@mirasaki-oss/${path.split('/')[1]}`,
					version: '1.0.0',
					publishConfig: {
						registry: 'https://registry.npmjs.org/',
						access: 'public',
					},
				})
			);
		}
		const parts = scripts['publish:github'].split(' && ');
		assert.equal(parts[0], 'pnpm run publish:prepare');
		assert.equal(parts[2], 'changeset publish');
		execFileSync('sh', ['-c', parts[1]], {
			cwd: directory,
			env: { ...process.env, CI: 'true' },
		});
		for (const path of ['vendor/one', 'vendor/two', 'packages/private']) {
			const manifest = JSON.parse(
				readFileSync(join(directory, path, 'package.json'), 'utf8')
			);
			assert.equal(
				manifest.publishConfig.registry,
				path.startsWith('vendor/')
					? 'https://npm.pkg.github.com/'
					: 'https://registry.npmjs.org/'
			);
			assert.equal(manifest.publishConfig.access, 'public');
		}
		assert.equal(
			scripts['publish:ci'],
			'pnpm run publish:prepare && changeset publish'
		);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
