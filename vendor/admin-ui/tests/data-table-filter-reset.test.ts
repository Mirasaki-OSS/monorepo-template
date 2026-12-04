import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	type ColumnFiltersState,
	type TableFeatures,
	useTable,
} from '@tanstack/react-table';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DataTableFilterList } from '../src/components/data-table/data-table-filter-list';
import { DataTableFilterMenu } from '../src/components/data-table/data-table-filter-menu';
import { dataTableFeatures } from '../src/hooks/use-data-table';

describe('filter reset', () => {
	for (const [name, FilterControl] of [
		['list', DataTableFilterList],
		['menu', DataTableFilterMenu],
	] as const) {
		it(`${name} clears the table's column filters`, () => {
			let columnFilters: ColumnFiltersState = [
				{ id: 'roles', value: ['admin'] },
			];
			let reset: (() => void) | undefined;

			function findReset(node: React.ReactNode): void {
				React.Children.forEach(node, (child) => {
					if (
						!React.isValidElement<{
							children?: React.ReactNode;
							'aria-label'?: string;
							onClick?: () => void;
						}>(child)
					)
						return;
					if (
						child.props.children === 'Reset filters' ||
						child.props['aria-label'] === 'Reset all filters'
					) {
						reset = child.props.onClick;
					}
					findReset(child.props.children);
				});
			}

			function Capture() {
				const table = useTable<TableFeatures, { roles: string[] }>({
					features: dataTableFeatures,
					columns: [{ accessorKey: 'roles', enableColumnFilter: true }],
					data: [{ roles: ['admin'] }],
					state: { columnFilters },
					onColumnFiltersChange: (updater) => {
						columnFilters =
							typeof updater === 'function' ? updater(columnFilters) : updater;
					},
				});
				findReset(FilterControl({ table }));
				return null;
			}

			const filters = JSON.stringify([
				{
					id: 'roles',
					value: ['admin'],
					variant: 'multiSelect',
					operator: 'inArray',
					filterId: 'roles-filter',
				},
			]);
			renderToStaticMarkup(
				createElement(
					NuqsTestingAdapter,
					{
						searchParams: new URLSearchParams({ filters }).toString(),
					} as React.ComponentProps<typeof NuqsTestingAdapter>,
					createElement(Capture)
				)
			);
			assert.ok(reset);
			reset();
			assert.deepEqual(columnFilters, []);
		});
	}
});
