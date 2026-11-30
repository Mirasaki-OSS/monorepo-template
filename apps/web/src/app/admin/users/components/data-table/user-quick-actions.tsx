import type { Table } from '@md-oss/admin-ui/types/data-table';
import type { UserView } from '@md-oss/api/types';
import { Button } from '@md-oss/design-system/components/ui/button';

type QuickFilterId = 'status' | 'authMethods' | 'roles' | 'permissions';

export function QuickUserFilters({
  table,
  authMethodOptions,
  roleOptions,
  permissionOptions,
}: {
  table: Table<UserView>;
  authMethodOptions: Array<{ label: string; value: string }>;
  roleOptions: Array<{ label: string; value: string }>;
  permissionOptions: Array<{ label: string; value: string }>;
}) {
  const isDisabled = (id: QuickFilterId) =>
    table.options.meta?.disabledFilterColumnIds?.includes(id) ?? false;
  const hasMultiSelectFilterValue = (id: QuickFilterId, value: string) => {
    const current = table.getColumn(id)?.getFilterValue();
    return Array.isArray(current) && current.includes(value);
  };
  const setMultiSelectQuickFilter = (id: QuickFilterId, value: string) => {
    const column = table.getColumn(id);
    if (!column) throw new Error(`Missing quick filter column: ${id}`);
    column.setFilterValue((current: unknown) => {
      const values = Array.isArray(current) ? current : [];
      const next = values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value];
      return next.length > 0 ? next : undefined;
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">Quick Filters:</span>
      {[
        { label: 'Verified', value: 'verified' },
        { label: 'Unverified', value: 'unverified' },
      ].map((item) => {
        const active = hasMultiSelectFilterValue('status', item.value);
        return (
          <Button
            key={item.value}
            size="sm"
            variant={active ? 'default' : 'outline'}
            className="h-7"
            disabled={isDisabled('status')}
            aria-disabled={isDisabled('status')}
            title={
              isDisabled('status')
                ? 'Edit this column in the filter list'
                : undefined
            }
            onClick={() => setMultiSelectQuickFilter('status', item.value)}
          >
            {item.label}
          </Button>
        );
      })}
      {authMethodOptions.map((item) => {
        const active = hasMultiSelectFilterValue('authMethods', item.value);
        return (
          <Button
            key={item.value}
            size="sm"
            variant={active ? 'default' : 'outline'}
            className="h-7"
            disabled={isDisabled('authMethods')}
            aria-disabled={isDisabled('authMethods')}
            title={
              isDisabled('authMethods')
                ? 'Edit this column in the filter list'
                : undefined
            }
            onClick={() => setMultiSelectQuickFilter('authMethods', item.value)}
          >
            {item.label}
          </Button>
        );
      })}
      {roleOptions.map((item) => {
        const active = hasMultiSelectFilterValue('roles', item.value);
        return (
          <Button
            key={item.value}
            size="sm"
            variant={active ? 'default' : 'outline'}
            className="h-7"
            disabled={isDisabled('roles')}
            aria-disabled={isDisabled('roles')}
            title={
              isDisabled('roles')
                ? 'Edit this column in the filter list'
                : undefined
            }
            onClick={() => setMultiSelectQuickFilter('roles', item.value)}
          >
            {item.label}
          </Button>
        );
      })}
      {permissionOptions.map((item) => {
        const active = hasMultiSelectFilterValue('permissions', item.value);
        return (
          <Button
            key={item.value}
            size="sm"
            variant={active ? 'default' : 'outline'}
            className="h-7"
            disabled={isDisabled('permissions')}
            aria-disabled={isDisabled('permissions')}
            title={
              isDisabled('permissions')
                ? 'Edit this column in the filter list'
                : undefined
            }
            onClick={() => setMultiSelectQuickFilter('permissions', item.value)}
          >
            {item.label}
          </Button>
        );
      })}
    </div>
  );
}
