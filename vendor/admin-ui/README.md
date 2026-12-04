# @md-oss/admin-ui

Reusable administration components and utilities built on `@md-oss/design-system`, TanStack Table, and nuqs.

## Features

- Server-driven data tables with URL-synchronized pagination, sorting, and filtering
- Toolbars, column headers, pagination, sorting, filter controls, and loading skeletons
- Typed column metadata, filter operators, URL parsers, and column pinning helpers
- Toolbar and rule-based filter controls

## Installation

```bash
pnpm add @md-oss/admin-ui @md-oss/design-system react react-dom tailwindcss nuqs
```

In a workspace using these packages from this repository, use `workspace:^` for the `@md-oss` dependencies instead. Install the nuqs adapter appropriate for your framework.

For Tailwind CSS v4, include the design system styles and this package's source scanner in your global CSS:

```css
@import "@md-oss/design-system/styles/globals.css";
@import "@md-oss/admin-ui/styles.css";
```

The package publishes its source so Tailwind can discover its classes. Next.js consumers using workspace source exports should also add `@md-oss/admin-ui` and `@md-oss/design-system` to `transpilePackages`.

## Data table

Wrap the application in the appropriate nuqs adapter, for example `NuqsAdapter` from `nuqs/adapters/next/app`. Supply data for the current page and the total page count from your server:

```tsx
'use client';

import { DataTable } from '@md-oss/admin-ui/components/data-table/data-table';
import { DataTableColumnHeader } from '@md-oss/admin-ui/components/data-table/data-table-column-header';
import { DataTableToolbar } from '@md-oss/admin-ui/components/data-table/data-table-toolbar';
import {
	dataTableFeatures,
	useDataTable,
} from '@md-oss/admin-ui/hooks/use-data-table';
import { columnMeta } from '@md-oss/admin-ui/lib/data-table';
import type { ColumnDef } from '@md-oss/admin-ui/types/data-table';

type User = { id: string; name: string };

const columns: ColumnDef<User>[] = [
	{
		id: 'name',
		accessorKey: 'name',
		header: ({ column }) => (
			<DataTableColumnHeader column={column} label="Name" />
		),
		meta: columnMeta({
			label: 'Name',
			variant: 'text',
			placeholder: 'Search names',
		}),
		enableColumnFilter: true,
	},
];

export function UsersTable({
	users,
	pageCount,
}: {
	users: User[];
	pageCount: number;
}) {
	const { table } = useDataTable({
		data: users,
		columns,
		pageCount,
		features: dataTableFeatures,
		getRowId: (user) => user.id,
		initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
	});

	return (
		<DataTable table={table}>
			<DataTableToolbar table={table} />
		</DataTable>
	);
}
```

`useDataTable` uses manual pagination, sorting, and filtering: fetch the corresponding page from your server when URL state changes. It does not fetch or filter your data for you. `DataTable` renders pagination below the rows. The hook accepts options such as `queryKeys`, `history`, `debounceMs`, `throttleMs`, and `initialState`.

## Filter rules and sorting

Use `DataTableAdvancedToolbar`, `DataTableFilterList` or `DataTableFilterMenu`, and `DataTableSortList`. Column `meta` describes the filter `variant`, `label`, `options`, and other UI hints; supported variants and operators are exported from `config/data-table`.

The `filters` URL parameter is the source of truth for both filter rules and the toolbar. Fetch filtered results from the API using these rules and the `joinOperator` parameter; no client-side filtering is performed. Toolbar controls edit compatible rules and are disabled when a column has multiple rules or an operator they cannot represent. Edit those rules in the filter list or menu instead. Resetting filters clears all rules.

```tsx
import { DataTableAdvancedToolbar } from '@md-oss/admin-ui/components/data-table/data-table-advanced-toolbar';
import { DataTableFilterList } from '@md-oss/admin-ui/components/data-table/data-table-filter-list';
import { DataTableSortList } from '@md-oss/admin-ui/components/data-table/data-table-sort-list';

// Inside a component with a table created using useDataTable:
<DataTableAdvancedToolbar table={table}>
	<DataTableFilterList table={table} />
	<DataTableSortList table={table} />
</DataTableAdvancedToolbar>;
```

`getSortingStateParser` and `getFiltersStateParser` from `lib/parsers` create nuqs parsers. Pass permitted column IDs to reject unknown IDs. `validateFilters` from `lib/data-table` is a lightweight guard for arrays whose entries have string `id`, `variant`, and `operator` fields; it does not validate filter values, operator membership, or `filterId`. Use the stricter filter parser or server-side validation when those constraints are required.

## Entrypoints

- `components/data-table/data-table` - table and pagination
- `components/data-table/data-table-toolbar`, `data-table-advanced-toolbar` - standard and advanced toolbar layouts
- `components/data-table/data-table-filter-list`, `data-table-filter-menu`, `data-table-sort-list` - filter rule and sort controls
- `components/data-table/data-table-column-header`, `data-table-view-options`, `data-table-pagination`, `data-table-skeleton` - individual table controls and loading state
- `components/data-table/data-table-date-filter`, `data-table-faceted-filter`, `data-table-range-filter`, `data-table-slider-filter` - individual filters
- `hooks/use-data-table` - table state and TanStack features
- `lib/data-table` - `columnMeta`, `isFilterItem`, `validateFilters`, filter and pinning helpers
- `lib/parsers`, `config/data-table`, `types/data-table` - URL parsers, filter configuration, and types

## Migration from the design system

Data table entrypoints previously under `@md-oss/design-system` now use the same subpaths under `@md-oss/admin-ui`. Shared UI primitives remain in `@md-oss/design-system`.
