'use client';

import { DataTableDateFilter } from '@md-oss/admin-ui/components/data-table/data-table-date-filter';
import { DataTableFacetedFilter } from '@md-oss/admin-ui/components/data-table/data-table-faceted-filter';
import { DataTableSliderFilter } from '@md-oss/admin-ui/components/data-table/data-table-slider-filter';
import { DataTableViewOptions } from '@md-oss/admin-ui/components/data-table/data-table-view-options';
import type { Column, RowData, Table } from '@md-oss/admin-ui/types/data-table';
import { Button } from '@md-oss/design-system/components/ui/button';
import { Input } from '@md-oss/design-system/components/ui/input';
import { cn } from '@md-oss/design-system/lib/utils';
import { X } from 'lucide-react';
import * as React from 'react';

interface DataTableToolbarProps<TData extends RowData>
	extends React.ComponentProps<'div'> {
	table: Table<TData>;
	afterViewOptions?: React.ReactNode;
}

export function DataTableToolbar<TData extends RowData>({
	table,
	children,
	className,
	afterViewOptions,
	...props
}: DataTableToolbarProps<TData>) {
	const isFiltered = table.options.meta?.filters
		? table.options.meta.filters.length > 0
		: table.state.columnFilters.length > 0;

	const columns = React.useMemo(
		() => table.getAllColumns().filter((column) => column.getCanFilter()),
		[table]
	);

	const onReset = React.useCallback(() => {
		if (table.options.meta?.resetFilters) {
			table.options.meta.resetFilters();
		} else {
			table.resetColumnFilters();
		}
	}, [table]);

	return (
		<div
			role="toolbar"
			aria-orientation="horizontal"
			className={cn(
				'flex w-full items-start justify-between gap-2 p-1',
				className
			)}
			{...props}
		>
			<div className="flex flex-1 flex-wrap items-center gap-2">
				{columns.map((column) => (
					<DataTableToolbarFilter
						key={column.id}
						column={column}
						disabled={table.options.meta?.disabledFilterColumnIds?.includes(
							column.id
						)}
					/>
				))}
				{isFiltered && (
					<Button
						aria-label="Reset filters"
						variant="outline"
						size="sm"
						className="border-dashed"
						onClick={onReset}
					>
						<X />
						Reset
					</Button>
				)}
			</div>
			<div className="flex items-center gap-2">
				{children}
				<DataTableViewOptions table={table} align="end" />
				{afterViewOptions}
			</div>
		</div>
	);
}
interface DataTableToolbarFilterProps<TData extends RowData> {
	column: Column<TData>;
	disabled?: boolean;
}

function DataTableToolbarFilter<TData extends RowData>({
	column,
	disabled,
}: DataTableToolbarFilterProps<TData>) {
	{
		const columnMeta = column.columnDef.meta;

		const onFilterRender = React.useCallback(() => {
			if (!columnMeta?.variant) return null;
			if (disabled) {
				return (
					<Button
						variant="outline"
						size="sm"
						disabled
						aria-disabled
						title="Edit this column in the filter list"
					>
						{columnMeta.label ?? column.id} (filter rules)
					</Button>
				);
			}

			switch (columnMeta.variant) {
				case 'text':
					return (
						<Input
							placeholder={columnMeta.placeholder ?? columnMeta.label}
							value={(column.getFilterValue() as string) ?? ''}
							onChange={(event) => column.setFilterValue(event.target.value)}
							className="h-8 w-40 lg:w-56"
						/>
					);

				case 'number':
					return (
						<div className="relative">
							<Input
								type="number"
								inputMode="numeric"
								placeholder={columnMeta.placeholder ?? columnMeta.label}
								value={(column.getFilterValue() as string) ?? ''}
								onChange={(event) => column.setFilterValue(event.target.value)}
								className={cn('h-8 w-30', columnMeta.unit && 'pe-8')}
							/>
							{columnMeta.unit && (
								<span className="absolute top-0 inset-e-0 bottom-0 flex items-center rounded-e-md bg-accent px-2 text-muted-foreground text-sm">
									{columnMeta.unit}
								</span>
							)}
						</div>
					);

				case 'range':
					return (
						<DataTableSliderFilter
							column={column}
							title={columnMeta.label ?? column.id}
						/>
					);

				case 'date':
				case 'dateRange':
					return (
						<DataTableDateFilter
							column={column}
							title={columnMeta.label ?? column.id}
							multiple={columnMeta.variant === 'dateRange'}
						/>
					);

				case 'select':
				case 'multiSelect':
					return (
						<DataTableFacetedFilter
							column={column}
							title={columnMeta.label ?? column.id}
							options={columnMeta.options ?? []}
							multiple={columnMeta.variant === 'multiSelect'}
						/>
					);

				default:
					return null;
			}
		}, [column, columnMeta, disabled]);

		return onFilterRender();
	}
}
