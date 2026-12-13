import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Column, Table } from '@md-oss/admin-ui/types/data-table';
import type { UserView } from '@md-oss/api/types';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuickUserFilters } from '../src/app/admin/users/components/data-table/user-quick-actions';

type QuickButtonProps = {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
};

function Capture({
  table,
  label,
  onCapture,
}: {
  table: Table<UserView>;
  label: string;
  onCapture: (button: React.ReactElement<QuickButtonProps> | undefined) => void;
}) {
  const content = QuickUserFilters({
    table,
    authMethodOptions: [],
    roleOptions: [],
    permissionOptions: [],
  });
  onCapture(
    React.Children.toArray(content.props.children).find(
      (child): child is React.ReactElement<QuickButtonProps> =>
        React.isValidElement<QuickButtonProps>(child) &&
        child.props.children === label
    )
  );
  return null;
}

function clickQuickFilter({
  columnFilters,
  searchParams = '',
  label,
  disabledColumnIds = [],
}: {
  columnFilters: Table<UserView>['state']['columnFilters'];
  searchParams?: string;
  label: string;
  disabledColumnIds?: string[];
}) {
  let update: { id: string; value: unknown } | undefined;
  let button: React.ReactElement<QuickButtonProps> | undefined;
  const table = {
    options: { meta: { disabledFilterColumnIds: disabledColumnIds } },
    getColumn: (id: string) =>
      ({
        getFilterValue: () =>
          columnFilters.find((filter) => filter.id === id)?.value,
        setFilterValue: (value: unknown) => {
          const current = columnFilters.find(
            (filter) => filter.id === id
          )?.value;
          update = {
            id,
            value: typeof value === 'function' ? value(current) : value,
          };
        },
      }) as Column<UserView>,
  } as Table<UserView>;

  renderToStaticMarkup(
    React.createElement(
      NuqsTestingAdapter,
      { searchParams } as React.ComponentProps<typeof NuqsTestingAdapter>,
      React.createElement(Capture, {
        table,
        label,
        onCapture: (captured) => {
          button = captured;
        },
      })
    )
  );
  assert.ok(button, `Quick filter ${label} was not rendered`);
  if (!button.props.disabled) button.props.onClick();
  return { update, disabled: button.props.disabled };
}

describe('user quick filters', () => {
  it('updates and clears the native column filter', () => {
    assert.deepEqual(
      clickQuickFilter({ columnFilters: [], label: 'Verified' }),
      { update: { id: 'status', value: ['verified'] }, disabled: false }
    );

    const filters = JSON.stringify([
      {
        id: 'status',
        value: ['verified'],
        variant: 'multiSelect',
        operator: 'inArray',
        filterId: 'status',
      },
    ]);
    const searchParams = new URLSearchParams({ status: 'verified', filters });
    assert.deepEqual(
      clickQuickFilter({
        columnFilters: [{ id: 'status', value: ['verified'] }],
        searchParams: searchParams.toString(),
        label: 'Verified',
      }),
      { update: { id: 'status', value: undefined }, disabled: false }
    );
  });

  it('uses the latest native value while its URL update is pending', () => {
    const filters = JSON.stringify([
      {
        id: 'status',
        value: ['verified'],
        variant: 'multiSelect',
        operator: 'inArray',
        filterId: 'status',
      },
    ]);
    const searchParams = new URLSearchParams({ status: 'verified', filters });
    assert.deepEqual(
      clickQuickFilter({
        columnFilters: [],
        searchParams: searchParams.toString(),
        label: 'Unverified',
      }),
      { update: { id: 'status', value: ['unverified'] }, disabled: false }
    );
    assert.deepEqual(
      clickQuickFilter({
        columnFilters: [{ id: 'status', value: ['verified'] }],
        label: 'Unverified',
      }),
      {
        update: { id: 'status', value: ['verified', 'unverified'] },
        disabled: false,
      }
    );
  });

  it('still toggles a filter created through the filter list', () => {
    const filters = JSON.stringify([
      {
        id: 'status',
        value: ['verified'],
        variant: 'multiSelect',
        operator: 'inArray',
        filterId: 'status-filter',
      },
    ]);
    assert.deepEqual(
      clickQuickFilter({
        columnFilters: [{ id: 'status', value: ['verified'] }],
        searchParams: new URLSearchParams({ filters }).toString(),
        label: 'Verified',
      }),
      { update: { id: 'status', value: undefined }, disabled: false }
    );
  });

  it('disables quick filters for incompatible rules', () => {
    assert.deepEqual(
      clickQuickFilter({
        columnFilters: [],
        disabledColumnIds: ['status'],
        label: 'Verified',
      }),
      { update: undefined, disabled: true }
    );
  });
});
