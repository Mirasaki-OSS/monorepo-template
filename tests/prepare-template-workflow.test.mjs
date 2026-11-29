import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

describe('prepare-template workflow', () => {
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
			preserveList(['apps-cli'], 'vendor/security, vendor/serdes'),
			'apps/cli,vendor/security,vendor/serdes'
		);
		assert.equal(
			preserveList(['apps-cli'], 'vendor/security;ignored'),
			'apps/cli'
		);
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
