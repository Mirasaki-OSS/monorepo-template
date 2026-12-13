import assert from 'node:assert/strict';
import { it } from 'node:test';

it('parses millisecond timestamps and ISO dates for API date filters', async () => {
	process.env.DATABASE_URL ??= 'postgres://localhost/test';
	const { sql } = await import('@md-oss/db');
	const { buildDateClause } = await import('../src/lib/filters');
	const column = sql.raw('created_at');
	for (const value of ['1735689600000', '2025-01-01T00:00:00.000Z']) {
		const clause = buildDateClause({ column, operator: 'eq', value });
		const date = clause?.queryChunks.find((chunk) => chunk instanceof Date);
		assert.ok(date instanceof Date);
		assert.equal(date.toISOString(), '2025-01-01T00:00:00.000Z');
	}
	assert.equal(
		buildDateClause({ column, operator: 'eq', value: '' }),
		undefined
	);
	assert.equal(
		buildDateClause({ column, operator: 'eq', value: 'invalid' }),
		undefined
	);
});
