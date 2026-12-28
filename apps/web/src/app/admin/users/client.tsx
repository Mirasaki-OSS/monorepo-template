'use client';

import {
  getFiltersStateParser,
  getSortingStateParser,
} from '@md-oss/admin-ui/lib/parsers';
import type {
  ClientAuthContext,
  ListUsersDefinitions,
  ListUsersInput,
} from '@md-oss/api/types';
import { HTTPErrorAlert } from '@md-oss/design-system/components/state/http-error-alert';
import { registerCodeBlockLanguage } from '@md-oss/design-system/components/ui/aceternity/code-block';
import { Button } from '@md-oss/design-system/components/ui/button';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RefreshCwIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import React from 'react';
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json';
import { useTRPC } from '@/lib/client/trpc';
import { UserDataTable } from './components/data-table/user-data-table';

registerCodeBlockLanguage('json', json);

export type AdminUsersPageClientProps = {
  auth: ClientAuthContext;
  definitions: ListUsersDefinitions;
};

export default function AdminUsersPageClient({
  auth,
  definitions,
}: AdminUsersPageClientProps) {
  const trpc = useTRPC();
  const router = useRouter();

  const sortableColumns = React.useMemo(() => {
    return new Set(definitions.sorting.sortableColumns);
  }, [definitions]);

  const defaultUsersListSorting = React.useMemo<
    ListUsersInput['sorting']
  >(() => {
    const serverDefaultSorting = definitions.sorting.defaultSorting;
    return serverDefaultSorting && serverDefaultSorting.length > 0
      ? serverDefaultSorting
      : [{ id: 'createdAt', desc: true }];
  }, [definitions]);

  const [page] = useQueryState('page', parseAsInteger.withDefault(1));
  const [perPage] = useQueryState('perPage', parseAsInteger.withDefault(10));
  const [filters] = useQueryState(
    'filters',
    getFiltersStateParser<Record<string, unknown>>(
      definitions.filtering.filterableColumns
    ).withDefault([])
  );
  const [sorting] = useQueryState(
    'sort',
    getSortingStateParser(sortableColumns).withDefault([])
  );

  const [joinOperator] = useQueryState(
    'joinOperator',
    parseAsString.withDefault('and')
  );

  const apiSorting = React.useMemo<ListUsersInput['sorting']>(() => {
    const mapped = sorting.flatMap((item) => {
      if (!sortableColumns.has(item.id)) {
        return [];
      }

      return [
        {
          id: item.id,
          desc: item.desc,
        },
      ];
    });

    return mapped.length > 0 ? mapped : defaultUsersListSorting;
  }, [defaultUsersListSorting, sortableColumns, sorting]);

  const listInput = React.useMemo<ListUsersInput>(
    () => ({
      filters: filters as ListUsersInput['filters'],
      pagination: {
        page,
        pageSize: perPage,
      },
      sorting: apiSorting,
      joinOperator: joinOperator === 'or' ? 'or' : 'and',
    }),
    [apiSorting, filters, joinOperator, page, perPage]
  );

  const { data, refetch, isLoading, isError, error, isRefetching } = useQuery({
    ...trpc.users.list.queryOptions(listInput),
    placeholderData: keepPreviousData,
  });

  const handleRefresh = async () => {
    await refetch();
    router.refresh();
  };

  if (isError) {
    return (
      <HTTPErrorAlert
        error={{
          ok: false,
          code: 'TRPC_ERROR',
          message: error.message,
          details: error.data ?? null,
          headers: {},
          statusCode: 500,
          statusText: 'Internal Server Error',
        }}
      />
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">
        Users ({data?.pagination?.totalCount ?? 0})
      </h1>
      <UserDataTable
        auth={auth}
        data={data?.items || []}
        isLoading={isLoading}
        pageCount={data?.pagination?.pageCount ?? 1}
        onRefresh={handleRefresh}
        RefreshButton={() => (
          <Button
            onClick={handleRefresh}
            disabled={isRefetching}
            size="icon-sm"
            variant="outline"
          >
            <RefreshCwIcon className="shrink-0" />
          </Button>
        )}
      />
    </div>
  );
}
