import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const installArgs = [
	'install',
	'--lockfile-only',
	'--ignore-scripts',
	'--no-frozen-lockfile',
	'--fix-lockfile',
	'--config.allowUnusedPatches=false',
	'--reporter=ndjson',
];

async function install() {
	const child = spawn('pnpm', installArgs, {
		stdio: ['ignore', 'inherit', 'pipe'],
	});
	const completion = new Promise((resolve, reject) => {
		child.once('error', reject);
		child.once('close', (code, signal) => resolve({ code, signal }));
	});
	const errors = [];
	for await (const line of createInterface({ input: child.stderr })) {
		const event = JSON.parse(line);
		if (event.level === 'error') errors.push(event);
		else if (event.level === 'warn') console.warn(event.message);
	}
	return { ...(await completion), errors };
}

function unusedSelectors(message, available) {
	const prefix = 'The following patches were not used: ';
	const index = message.indexOf(prefix);
	if (index === -1) throw new Error(`Unexpected pnpm patch error: ${message}`);
	const text = message.slice(index + prefix.length);
	function match(remaining, used) {
		const results = [];
		for (const selector of available) {
			if (used.includes(selector)) continue;
			if (remaining === selector) results.push([...used, selector]);
			else if (remaining.startsWith(`${selector}, `)) {
				results.push(
					...match(remaining.slice(selector.length + 2), [...used, selector])
				);
			}
			if (results.length > 1) break;
		}
		return results;
	}
	const matches = match(text, []);
	if (matches.length !== 1)
		throw new Error(`Could not identify unused patches: ${text}`);
	return matches[0];
}

const result = await install();
if (result.code !== 0) {
	if (
		result.errors.length !== 1 ||
		result.errors[0].code !== 'ERR_PNPM_UNUSED_PATCH'
	) {
		for (const error of result.errors)
			console.error(`${error.code}: ${error.message}`);
		throw new Error(`pnpm install failed (${result.signal ?? result.code})`);
	}
	const configured = JSON.parse(
		execFileSync('pnpm', ['config', 'get', 'patchedDependencies', '--json'], {
			encoding: 'utf8',
		})
	);
	const unused = unusedSelectors(
		result.errors[0].message,
		Object.keys(configured)
	);
	console.log(`Removing unused patches: ${unused.join(', ')}`);
	execFileSync(
		'pnpm',
		['patch-remove', ...unused, '--yes', '--ignore-scripts'],
		{ stdio: 'inherit' }
	);
	const retry = await install();
	if (retry.code !== 0) {
		for (const error of retry.errors)
			console.error(`${error.code}: ${error.message}`);
		throw new Error(`pnpm install failed (${retry.signal ?? retry.code})`);
	}
}
