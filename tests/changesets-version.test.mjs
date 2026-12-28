import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

test('changeset version formats changelogs with Biome', () => {
	const directory = mkdtempSync(join(tmpdir(), 'changeset-version-test-'));
	const run = (command, args) =>
		execFileSync(command, args, {
			cwd: directory,
			encoding: 'utf8',
			env: { ...process.env, CI: 'true' },
		});

	try {
		mkdirSync(join(directory, '.changeset'));
		mkdirSync(join(directory, 'vendor', 'example'), { recursive: true });
		symlinkSync(
			join(root, 'node_modules'),
			join(directory, 'node_modules'),
			'dir'
		);
		copyFileSync(join(root, 'biome.json'), join(directory, 'biome.json'));
		copyFileSync(
			join(root, '.changeset', 'config.json'),
			join(directory, '.changeset', 'config.json')
		);
		writeFileSync(
			join(directory, 'package.json'),
			JSON.stringify({
				name: 'changeset-fixture',
				private: true,
				packageManager: 'pnpm@10.28.0',
			})
		);
		writeFileSync(
			join(directory, 'pnpm-workspace.yaml'),
			'packages:\n  - vendor/*\n'
		);
		writeFileSync(
			join(directory, 'vendor', 'example', 'package.json'),
			JSON.stringify({ name: '@md-oss/example', version: '1.0.0' })
		);
		writeFileSync(
			join(directory, '.changeset', 'example.md'),
			'---\n"@md-oss/example": patch\n---\n\nExample change\n'
		);
		run('git', ['init', '-q']);
		run('git', [
			'add',
			'package.json',
			'pnpm-workspace.yaml',
			'biome.json',
			'.changeset',
			'vendor',
		]);
		run('git', [
			'-c',
			'user.name=Changesets Test',
			'-c',
			'user.email=changesets-test@example.invalid',
			'-c',
			'core.hooksPath=/dev/null',
			'commit',
			'-qm',
			'Add fixture',
		]);

		run('pnpm', ['exec', 'changeset', 'version']);

		const manifest = JSON.parse(
			readFileSync(join(directory, 'vendor', 'example', 'package.json'), 'utf8')
		);
		assert.equal(manifest.version, '1.0.1');
		assert.match(
			readFileSync(
				join(directory, 'vendor', 'example', 'CHANGELOG.md'),
				'utf8'
			),
			/Example change/
		);
		assert.equal(
			existsSync(join(directory, '.changeset', 'example.md')),
			false
		);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
