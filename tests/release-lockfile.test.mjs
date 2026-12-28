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

test('release install refreshes lockfile for all scope-renamed workspaces', () => {
	const directory = mkdtempSync(join(tmpdir(), 'release-lockfile-test-'));
	const run = (args) =>
		execFileSync('pnpm', args, {
			cwd: directory,
			env: { ...process.env, CI: 'true' },
			encoding: 'utf8',
		});
	const writeManifest = (path, manifest) =>
		writeFileSync(
			join(directory, path, 'package.json'),
			JSON.stringify(manifest)
		);

	try {
		mkdirSync(join(directory, 'apps', 'cli'), { recursive: true });
		mkdirSync(join(directory, 'vendor', 'common'), { recursive: true });
		writeFileSync(
			join(directory, 'pnpm-workspace.yaml'),
			'packages:\n  - apps/*\n  - vendor/*\n'
		);
		writeManifest('.', {
			name: 'fixture',
			private: true,
			packageManager: 'pnpm@12.31.0',
		});
		writeManifest('vendor/common', {
			name: '@md-oss/common',
			version: '1.0.0',
		});
		writeManifest('apps/cli', {
			name: 'cli',
			private: true,
			dependencies: { '@md-oss/common': 'workspace:^' },
		});
		run([
			'install',
			'-w',
			'--no-frozen-lockfile',
			'--offline',
			'--ignore-scripts',
		]);

		writeManifest('vendor/common', {
			name: '@mirasaki-oss/common',
			version: '1.0.0',
		});
		writeManifest('apps/cli', {
			name: 'cli',
			private: true,
			dependencies: { '@mirasaki-oss/common': 'workspace:^' },
		});
		const workflow = readFileSync(
			join(root, '.github/workflows/release.yaml'),
			'utf8'
		);
		const command = workflow.match(
			/run: (pnpm install (?:-w )?--no-frozen-lockfile[^\n]*)/
		);
		assert.ok(command, 'release install command must be present');
		run([...command[1].split(' ').slice(1), '--offline', '--ignore-scripts']);
		run(['install', '--frozen-lockfile', '--offline', '--ignore-scripts']);
		assert.ok(
			readFileSync(join(directory, 'pnpm-lock.yaml'), 'utf8').includes(
				"'@mirasaki-oss/common':"
			)
		);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
