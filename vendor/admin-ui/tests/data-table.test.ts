import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	isAdvancedFilterItem,
	validateAdvancedFilters,
} from '../src/lib/data-table';

describe('advanced filter validation', () => {
	it('accepts empty arrays and filters with arbitrary values', () => {
		const filters = [
			{
				id: 'status',
				value: ['active'],
				variant: 'multiSelect',
				operator: 'inArray',
			},
			{ id: 'name', value: null, variant: 'text', operator: 'eq' },
		];

		assert.deepEqual(validateAdvancedFilters([]), []);
		assert.equal(validateAdvancedFilters(filters), filters);
		assert.equal(isAdvancedFilterItem(filters[0]), true);
	});

	it('rejects non-arrays and arrays with malformed filter entries', () => {
		assert.equal(validateAdvancedFilters(null), null);
		assert.equal(validateAdvancedFilters({}), null);
		assert.equal(
			validateAdvancedFilters([{ id: 'name', variant: 'text' }]),
			null
		);
		assert.equal(
			validateAdvancedFilters([
				{ id: 'name', variant: 'text', operator: 'eq' },
				null,
			]),
			null
		);
	});
});
