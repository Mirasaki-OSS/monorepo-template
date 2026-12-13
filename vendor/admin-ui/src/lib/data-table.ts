import type {
	Column,
	ColumnDef,
	ColumnMeta,
	RowData,
	TableState,
} from '@md-oss/admin-ui/types/data-table';
import { isRecord } from '@md-oss/common/utils/records';
import { generateId } from '@md-oss/design-system/lib/id';
import { dataTableConfig } from '../config/data-table';
import type {
	ExtendedColumnFilter,
	FilterOperator,
	FilterVariant,
} from '../types/data-table';
import type { FilterItemSchema } from './parsers';

export function getColumnPinningStyle<TData extends RowData>({
	column,
	withBorder = false,
}: {
	column: Column<TData>;
	withBorder?: boolean;
}): React.CSSProperties {
	const isPinned = column.getIsPinned();
	const isLastLeftPinnedColumn =
		isPinned === 'start' && column.getIsLastColumn('start');
	const isFirstRightPinnedColumn =
		isPinned === 'end' && column.getIsFirstColumn('end');

	return {
		boxShadow: withBorder
			? isLastLeftPinnedColumn
				? '-4px 0 4px -4px var(--border) inset'
				: isFirstRightPinnedColumn
					? '4px 0 4px -4px var(--border) inset'
					: undefined
			: undefined,
		left: isPinned === 'start' ? `${column.getStart('start')}px` : undefined,
		right:
			isPinned === 'end'
				? `calc(${column.getAfter('end')}px - 1px)`
				: undefined,
		opacity: 1,
		position: isPinned ? 'sticky' : 'relative',
		background: isPinned ? 'var(--background)' : undefined,
		width: column.getSize(),
		zIndex: isPinned ? 1 : undefined,
	};
}

export function getFilterOperators(filterVariant: FilterVariant) {
	const operatorMap: Record<
		FilterVariant,
		{ label: string; value: FilterOperator }[]
	> = {
		text: dataTableConfig.textOperators,
		number: dataTableConfig.numericOperators,
		range: dataTableConfig.numericOperators,
		date: dataTableConfig.dateOperators,
		dateRange: dataTableConfig.dateOperators,
		boolean: dataTableConfig.booleanOperators,
		select: dataTableConfig.selectOperators,
		multiSelect: dataTableConfig.multiSelectOperators,
	};

	return operatorMap[filterVariant] ?? dataTableConfig.textOperators;
}

export function getDefaultFilterOperator(filterVariant: FilterVariant) {
	const operators = getFilterOperators(filterVariant);

	return operators[0]?.value ?? (filterVariant === 'text' ? 'iLike' : 'eq');
}

type SimpleFilterColumn = { id: string; variant: FilterVariant };

export function getSimpleFilterColumns<TData extends RowData>(
	columns: readonly ColumnDef<TData>[]
): SimpleFilterColumn[] {
	return columns.flatMap((column) => {
		const id =
			column.id ??
			('accessorKey' in column && typeof column.accessorKey === 'string'
				? column.accessorKey
				: undefined);
		const variant = column.meta?.variant;
		return column.enableColumnFilter && id && variant ? [{ id, variant }] : [];
	});
}

function getSimpleOperator(variant: FilterVariant): FilterOperator {
	if (variant === 'range' || variant === 'dateRange') return 'isBetween';
	return getDefaultFilterOperator(variant);
}

function getSimpleValue(
	filter: FilterItemSchema,
	variant: FilterVariant
): string | string[] | undefined {
	if (
		filter.variant !== variant ||
		filter.operator !== getSimpleOperator(variant)
	)
		return undefined;
	if (variant === 'multiSelect') {
		if (filter.value === '') return [];
		return Array.isArray(filter.value) ? filter.value : undefined;
	}
	if (variant === 'select') {
		return typeof filter.value === 'string'
			? filter.value
				? [filter.value]
				: []
			: undefined;
	}
	if (variant === 'range' || variant === 'dateRange') {
		if (!Array.isArray(filter.value) || filter.value.length !== 2)
			return undefined;
		if (
			variant === 'range' &&
			filter.value.some(
				(value) => value === '' || !Number.isFinite(Number(value))
			)
		)
			return undefined;
		if (
			variant === 'dateRange' &&
			filter.value.some(
				(value) => value !== '' && !Number.isFinite(Number(value))
			)
		)
			return undefined;
		return filter.value;
	}
	if (
		variant === 'date' &&
		filter.value !== '' &&
		(typeof filter.value !== 'string' || !Number.isFinite(Number(filter.value)))
	)
		return undefined;
	return typeof filter.value === 'string' ? filter.value : undefined;
}

export function getSimpleFilterState(
	filters: FilterItemSchema[],
	columns: SimpleFilterColumn[]
): {
	columnFilters: TableState['columnFilters'];
	disabledColumnIds: string[];
} {
	const columnFilters: TableState['columnFilters'] = [];
	const disabledColumnIds: string[] = [];
	for (const column of columns) {
		const matches = filters.filter((filter) => filter.id === column.id);
		if (matches.length === 0) continue;
		const value =
			matches.length === 1 && matches[0]
				? getSimpleValue(matches[0], column.variant)
				: undefined;
		if (value === undefined) {
			disabledColumnIds.push(column.id);
		} else if (Array.isArray(value) ? value.length > 0 : value !== '') {
			columnFilters.push({ id: column.id, value });
		}
	}
	return { columnFilters, disabledColumnIds };
}

function serializeSimpleValue(
	value: unknown,
	variant: FilterVariant
): string | string[] {
	if (variant === 'select') {
		if (
			Array.isArray(value) &&
			value.length === 1 &&
			typeof value[0] === 'string'
		)
			return value[0];
		throw new Error('A select filter must have exactly one string value.');
	}
	if (variant === 'multiSelect') {
		if (Array.isArray(value) && value.every((item) => typeof item === 'string'))
			return value;
		throw new Error('A multi-select filter must contain only strings.');
	}
	if (variant === 'range' || variant === 'dateRange') {
		if (
			Array.isArray(value) &&
			value.length === 2 &&
			value.every(
				(item) =>
					item === undefined ||
					typeof item === 'string' ||
					(typeof item === 'number' && Number.isFinite(item))
			)
		)
			return value.map((item) => (item === undefined ? '' : String(item)));
		throw new Error('A range filter must contain two valid bounds.');
	}
	if (
		typeof value === 'string' ||
		(variant === 'date' && typeof value === 'number' && Number.isFinite(value))
	)
		return String(value);
	throw new Error(`Invalid value for ${variant} filter.`);
}

export function updateSimpleFilters(
	filters: FilterItemSchema[],
	columns: SimpleFilterColumn[],
	nextColumnFilters: TableState['columnFilters']
): FilterItemSchema[] {
	const { columnFilters, disabledColumnIds } = getSimpleFilterState(
		filters,
		columns
	);
	let nextFilters = filters;
	for (const column of columns) {
		const previous = columnFilters.find((filter) => filter.id === column.id);
		const next = nextColumnFilters.find((filter) => filter.id === column.id);
		if (JSON.stringify(previous?.value) === JSON.stringify(next?.value))
			continue;
		if (disabledColumnIds.includes(column.id))
			throw new Error(
				`The ${column.id} filter must be edited in the filter list.`
			);

		const existing = nextFilters.find((filter) => filter.id === column.id);
		if (!next) {
			nextFilters = nextFilters.filter((filter) => filter !== existing);
			continue;
		}
		const value = serializeSimpleValue(next.value, column.variant);
		const updated: FilterItemSchema = {
			id: column.id,
			value,
			variant: column.variant,
			operator: getSimpleOperator(column.variant),
			filterId: existing?.filterId ?? generateId({ length: 8 }),
		};
		nextFilters = existing
			? nextFilters.map((filter) => (filter === existing ? updated : filter))
			: [...nextFilters, updated];
	}
	return nextFilters;
}

export function getValidFilters<TData>(
	filters: ExtendedColumnFilter<TData>[]
): ExtendedColumnFilter<TData>[] {
	return filters.filter(
		(filter) =>
			filter.operator === 'isEmpty' ||
			filter.operator === 'isNotEmpty' ||
			(Array.isArray(filter.value)
				? filter.value.length > 0
				: filter.value !== '' &&
					filter.value !== null &&
					filter.value !== undefined)
	);
}

export type FilterItem = {
	id: string;
	value: unknown;
	variant: string;
	operator: string;
	filterId?: string;
};

export const isFilterItem = (value: unknown): value is FilterItem => {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.variant === 'string' &&
		typeof value.operator === 'string'
	);
};

export const validateFilters = (value: unknown) => {
	if (!Array.isArray(value)) return null;
	return value.every(isFilterItem) ? value : null;
};

export const columnMeta = <TData extends RowData, TValue>(
	meta: ColumnMeta<TData, TValue>
): ColumnMeta<TData, TValue> => {
	return meta;
};
