import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { syncPackageExports } from '../vendor/scripts/src/sync-package-exports.ts';

import './changesets-version.test.mjs';
import './release-lockfile.test.mjs';
import './release-registry.test.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function assertNonEmptyString(value, field) {
	assert.equal(typeof value, 'string', `${field} must be a string`);
	assert.ok(value.trim(), `${field} must not be empty`);
}

for (const group of ['packages', 'vendor']) {
	for (const entry of readdirSync(join(root, group), { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const directory = join(root, group, entry.name);
		const manifestPath = join(directory, 'package.json');
		if (!existsSync(manifestPath)) continue;

		test(`${group}/${entry.name} has valid development and publish exports`, async () => {
			const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
			assert.ok(manifest.exports, 'exports are required');
			assert.ok(manifest.publishConfig, 'publishConfig is required');

			const keys = Object.keys(manifest);
			assert.equal(
				keys.indexOf('publishConfig'),
				keys.indexOf('exports') + 1,
				'publishConfig must immediately follow exports'
			);

			for (const [key, target] of Object.entries(manifest.exports)) {
				assert.equal(
					typeof target,
					'string',
					`${key} must be a development path`
				);
				assert.ok(!target.startsWith('./dist/'), `${key} must not target dist`);
				assert.ok(
					existsSync(join(directory, target)),
					`${key}: ${target} is missing`
				);
			}

			if (group === 'vendor') {
				assert.equal(manifest.private, false, 'vendor packages must be public');
				for (const field of [
					'name',
					'version',
					'description',
					'license',
					'homepage',
					'type',
				]) {
					assertNonEmptyString(manifest[field], field);
				}
				assert.ok(
					manifest.repository && typeof manifest.repository === 'object',
					'repository must be an object'
				);
				assertNonEmptyString(manifest.repository.type, 'repository.type');
				assertNonEmptyString(manifest.repository.url, 'repository.url');
				assert.equal(manifest.repository.directory, `vendor/${entry.name}`);
				assert.ok(
					manifest.author && typeof manifest.author === 'object',
					'author must be an object'
				);
				for (const field of ['name', 'email', 'url']) {
					assertNonEmptyString(manifest.author[field], `author.${field}`);
				}
				assert.ok(Array.isArray(manifest.files), 'files must be an array');
				assert.ok(
					manifest.files.includes('README.md'),
					'files must include README.md'
				);
				assert.ok(
					manifest.files.includes('LICENSE'),
					'files must include LICENSE'
				);
				assert.ok(
					typeof manifest.sideEffects === 'boolean' ||
						Array.isArray(manifest.sideEffects),
					'sideEffects must be a boolean or array'
				);
				assert.equal(manifest.publishConfig.access, 'public');
				assert.equal(
					manifest.publishConfig.registry,
					'https://registry.npmjs.org/'
				);
			}

			const { changed, next } = await syncPackageExports({
				cwd: directory,
				dryRun: true,
			});
			if (manifest.publishConfig.exports) {
				assert.equal(
					changed,
					false,
					'publish exports must match development exports'
				);
			} else {
				assert.deepEqual(
					next,
					manifest.exports,
					'source exports require publish mappings'
				);
			}
		});
	}
}
