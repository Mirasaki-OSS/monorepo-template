import {
	getSimpleFilterColumns,
	getSimpleFilterState,
	updateSimpleFilters,
} from '@md-oss/admin-ui/lib/data-table';
import {
	getFiltersStateParser,
	getSortingStateParser,
} from '@md-oss/admin-ui/lib/parsers';
import type {
	RowData,
	TableOptions,
	TableState,
	VisibilityState,
} from '@md-oss/admin-ui/types/data-table';
import {
	type ColumnFiltersState,
	createCoreRowModel,
	createFacetedMinMaxValues,
	createFacetedRowModel,
	createFacetedUniqueValues,
	createFilteredRowModel,
	createPaginatedRowModel,
	createSortedRowModel,
	filterFn_arrIncludes,
	filterFn_equals,
	filterFn_includesString,
	filterFn_inDateRange,
	filterFn_inNumberRange,
	filterFn_weakEquals,
	type PaginationState,
	type RowSelectionState,
	type SortingState,
	stockFeatures,
	tableFeatures,
	type Updater,
	useTable,
} from '@tanstack/react-table';
import {
	debounce,
	parseAsInteger,
	type UseQueryStateOptions,
	useQueryState,
} from 'nuqs';
import * as React from 'react';
import type { ExtendedColumnSort, QueryKeys } from '../types/data-table';

const PAGE_KEY = 'page';
const PER_PAGE_KEY = 'perPage';
const SORT_KEY = 'sort';
const FILTERS_KEY = 'filters';
const JOIN_OPERATOR_KEY = 'joinOperator';
const DEBOUNCE_MS = 300;
const THROTTLE_MS = 50;

export const dataTableFeatures = tableFeatures({
	...stockFeatures,
	coreRowModel: createCoreRowModel(),
	filteredRowModel: createFilteredRowModel(),
	paginatedRowModel: createPaginatedRowModel(),
	sortedRowModel: createSortedRowModel(),
	facetedRowModel: createFacetedRowModel(),
	facetedUniqueValues: createFacetedUniqueValues(),
	facetedMinMaxValues: createFacetedMinMaxValues(),
	filterFns: {
		arrIncludes: filterFn_arrIncludes,
		equals: filterFn_equals,
		inDateRange: filterFn_inDateRange,
		inNumberRange: filterFn_inNumberRange,
		includesString: filterFn_includesString,
		weakEquals: filterFn_weakEquals,
	},
});

interface UseDataTableProps<TData extends RowData>
	extends Omit<
			TableOptions<TData>,
			| 'state'
			| 'pageCount'
			| 'getCoreRowModel'
			| 'manualFiltering'
			| 'manualPagination'
			| 'manualSorting'
		>,
		Required<Pick<TableOptions<TData>, 'pageCount'>> {
	initialState?: Omit<Partial<TableState>, 'sorting'> & {
		sorting?: ExtendedColumnSort<TData>[];
	};
	queryKeys?: Partial<QueryKeys>;
	history?: 'push' | 'replace';
	debounceMs?: number;
	throttleMs?: number;
	clearOnDefault?: boolean;
	scroll?: boolean;
	shallow?: boolean;
	startTransition?: React.TransitionStartFunction;
}

export function useDataTable<TData extends RowData>(
	props: UseDataTableProps<TData>
) {
	const {
		columns,
		pageCount = -1,
		initialState,
		queryKeys,
		history = 'replace',
		debounceMs = DEBOUNCE_MS,
		throttleMs = THROTTLE_MS,
		clearOnDefault = false,
		scroll = false,
		shallow = true,
		startTransition,
		...tableProps
	} = props;
	const pageKey = queryKeys?.page ?? PAGE_KEY;
	const perPageKey = queryKeys?.perPage ?? PER_PAGE_KEY;
	const sortKey = queryKeys?.sort ?? SORT_KEY;
	const filtersKey = queryKeys?.filters ?? FILTERS_KEY;
	const joinOperatorKey = queryKeys?.joinOperator ?? JOIN_OPERATOR_KEY;

	const queryStateOptions = React.useMemo<
		Omit<UseQueryStateOptions<string>, 'parse'>
	>(
		() => ({
			history,
			scroll,
			shallow,
			throttleMs,
			debounceMs,
			clearOnDefault,
			startTransition,
		}),
		[
			history,
			scroll,
			shallow,
			throttleMs,
			debounceMs,
			clearOnDefault,
			startTransition,
		]
	);

	const [rowSelection, setRowSelection] = React.useState<RowSelectionState>(
		initialState?.rowSelection ?? {}
	);
	const [columnVisibility, setColumnVisibility] =
		React.useState<VisibilityState>(initialState?.columnVisibility ?? {});

	const [page, setPage] = useQueryState(
		pageKey,
		parseAsInteger.withOptions(queryStateOptions).withDefault(1)
	);
	const [perPage, setPerPage] = useQueryState(
		perPageKey,
		parseAsInteger
			.withOptions(queryStateOptions)
			.withDefault(initialState?.pagination?.pageSize ?? 10)
	);

	const pagination: PaginationState = React.useMemo(() => {
		return {
			pageIndex: page - 1, // zero-based index -> one-based index
			pageSize: perPage,
		};
	}, [page, perPage]);

	const onPaginationChange = React.useCallback(
		(updaterOrValue: Updater<PaginationState>) => {
			if (typeof updaterOrValue === 'function') {
				const newPagination = updaterOrValue(pagination);
				void setPage(newPagination.pageIndex + 1);
				void setPerPage(newPagination.pageSize);
			} else {
				void setPage(updaterOrValue.pageIndex + 1);
				void setPerPage(updaterOrValue.pageSize);
			}
		},
		[pagination, setPage, setPerPage]
	);

	const columnIds = React.useMemo(() => {
		return new Set(
			columns.map((column) => column.id).filter(Boolean) as string[]
		);
	}, [columns]);

	const [sorting, setSorting] = useQueryState(
		sortKey,
		getSortingStateParser<TData>(columnIds)
			.withOptions(queryStateOptions)
			.withDefault(initialState?.sorting ?? [])
	);

	const onSortingChange = React.useCallback(
		(updaterOrValue: Updater<SortingState>) => {
			if (typeof updaterOrValue === 'function') {
				const newSorting = updaterOrValue(sorting);
				setSorting(newSorting as ExtendedColumnSort<TData>[]);
			} else {
				setSorting(updaterOrValue as ExtendedColumnSort<TData>[]);
			}
		},
		[sorting, setSorting]
	);

	const simpleColumns = React.useMemo(
		() => getSimpleFilterColumns(columns),
		[columns]
	);
	const filterColumnIds = React.useMemo(
		() =>
			columns.flatMap((column) => {
				if (!column.enableColumnFilter) return [];
				const id =
					column.id ??
					('accessorKey' in column && typeof column.accessorKey === 'string'
						? column.accessorKey
						: undefined);
				return id ? [id] : [];
			}),
		[columns]
	);
	const [filters, setFilters] = useQueryState(
		filtersKey,
		getFiltersStateParser<Record<string, unknown>>(filterColumnIds)
			.withDefault([])
			.withOptions({
				history,
				scroll,
				shallow,
				clearOnDefault: true,
				limitUrlUpdates: debounce(debounceMs),
				startTransition,
			})
	);
	const { columnFilters, disabledColumnIds } = React.useMemo(
		() => getSimpleFilterState(filters, simpleColumns),
		[filters, simpleColumns]
	);

	const onColumnFiltersChange = React.useCallback(
		(updaterOrValue: Updater<ColumnFiltersState>) => {
			void setFilters((prev) => {
				const current = getSimpleFilterState(prev, simpleColumns).columnFilters;
				const next =
					typeof updaterOrValue === 'function'
						? updaterOrValue(current)
						: updaterOrValue;
				return updateSimpleFilters(prev, simpleColumns, next);
			});
			void setPage(1);
		},
		[setFilters, setPage, simpleColumns]
	);
	const resetFilters = React.useCallback(() => {
		void setFilters(null);
		void setPage(1);
	}, [setFilters, setPage]);

	const table = useTable({
		...tableProps,
		features: dataTableFeatures,
		columns,
		initialState,
		pageCount,
		state: {
			pagination,
			sorting,
			columnVisibility,
			rowSelection,
			columnFilters,
		},
		defaultColumn: {
			...tableProps.defaultColumn,
			enableColumnFilter: false,
		},
		enableRowSelection: true,
		onRowSelectionChange: setRowSelection,
		onPaginationChange,
		onSortingChange,
		onColumnFiltersChange,
		onColumnVisibilityChange: setColumnVisibility,
		manualPagination: true,
		manualSorting: true,
		manualFiltering: true,
		meta: {
			...tableProps.meta,
			filters,
			disabledFilterColumnIds: disabledColumnIds,
			resetFilters,
			queryKeys: {
				page: pageKey,
				perPage: perPageKey,
				sort: sortKey,
				filters: filtersKey,
				joinOperator: joinOperatorKey,
			},
		},
	});

	return React.useMemo(
		() => ({ table, shallow, debounceMs, throttleMs }),
		[table, shallow, debounceMs, throttleMs]
	);
}
