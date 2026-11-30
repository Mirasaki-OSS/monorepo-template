import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { useTable } from '@tanstack/react-table';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { dataTableFeatures } from '../src/hooks/use-data-table';
import {
	getSimpleFilterState,
	isFilterItem,
	updateSimpleFilters,
	validateFilters,
} from '../src/lib/data-table';
import { getFiltersStateParser } from '../src/lib/parsers';

describe('shared filters', () => {
	const columns = [
		{ id: 'roles', variant: 'multiSelect' as const },
		{ id: 'query', variant: 'text' as const },
	];
	const role = {
		id: 'roles',
		value: ['support'],
		variant: 'multiSelect' as const,
		operator: 'inArray' as const,
		filterId: 'original',
	};
	const complex = {
		id: 'query',
		value: 'admin',
		variant: 'text' as const,
		operator: 'notILike' as const,
		filterId: 'complex',
	};

	it('projects and updates simple rules without losing complex rules or IDs', () => {
		assert.deepEqual(getSimpleFilterState([role, complex], columns), {
			columnFilters: [{ id: 'roles', value: ['support'] }],
			disabledColumnIds: ['query'],
		});
		assert.deepEqual(
			updateSimpleFilters([role, complex], columns, [
				{ id: 'roles', value: ['support', 'user'] },
			]),
			[{ ...role, value: ['support', 'user'] }, complex]
		);
		assert.deepEqual(updateSimpleFilters([role, complex], columns, []), [
			complex,
		]);
	});

	it('does not overwrite duplicate rules', () => {
		const filters = [role, { ...role, filterId: 'second' }];
		assert.deepEqual(getSimpleFilterState(filters, columns), {
			columnFilters: [],
			disabledColumnIds: ['roles'],
		});
		assert.throws(() =>
			updateSimpleFilters(filters, columns, [{ id: 'roles', value: ['user'] }])
		);
	});

	it('compares array values and rule identities', () => {
		const parser = getFiltersStateParser<Record<string, unknown>>();
		assert.equal(parser.eq?.([role], [{ ...role, value: ['support'] }]), true);
		assert.equal(parser.eq?.([role], [{ ...role, filterId: 'other' }]), false);
		assert.equal(parser.eq?.([role], [{ ...role, id: 'other' }]), false);
		assert.equal(parser.eq?.([role], [{ ...role, value: ['user'] }]), false);
	});
});

describe('filter validation', () => {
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

		assert.deepEqual(validateFilters([]), []);
		assert.equal(validateFilters(filters), filters);
		assert.equal(isFilterItem(filters[0]), true);
	});

	it('rejects non-arrays and arrays with malformed filter entries', () => {
		assert.equal(validateFilters(null), null);
		assert.equal(validateFilters({}), null);
		assert.equal(validateFilters([{ id: 'name', variant: 'text' }]), null);
		assert.equal(
			validateFilters([{ id: 'name', variant: 'text', operator: 'eq' }, null]),
			null
		);
	});
});

describe('data table automatic filters', () => {
	it('filters array-valued columns using the registered auto filter', () => {
		function Table() {
			const table = useTable({
				features: dataTableFeatures,
				columns: [{ accessorKey: 'roles', enableColumnFilter: true }],
				data: [{ roles: ['admin'] }, { roles: ['member'] }],
				initialState: { columnFilters: [{ id: 'roles', value: ['admin'] }] },
			});
			return createElement(
				'div',
				null,
				table
					.getFilteredRowModel()
					.rows.map((row) => row.original.roles[0])
					.join(',')
			);
		}
		assert.equal(
			renderToStaticMarkup(createElement(Table)),
			'<div>admin</div>'
		);
	});

	it('resolves auto filters for all supported value types', () => {
		function Table() {
			const table = useTable({
				features: dataTableFeatures,
				columns: [
					{ accessorKey: 'text' },
					{ accessorKey: 'number' },
					{ accessorKey: 'bool' },
					{ accessorKey: 'date' },
					{ accessorKey: 'empty' },
				],
				data: [
					{
						text: 'hello',
						number: 12,
						bool: true,
						date: new Date('2025-01-01'),
						empty: null,
					},
				],
			});
			const columns = ['text', 'number', 'bool', 'date', 'empty'];
			return createElement(
				'div',
				null,
				columns.every(
					(id) => typeof table.getColumn(id)?.getFilterFn() === 'function'
				)
					? 'ready'
					: 'missing'
			);
		}
		assert.equal(
			renderToStaticMarkup(createElement(Table)),
			'<div>ready</div>'
		);
	});
});
