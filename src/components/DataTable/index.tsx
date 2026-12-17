import React, { ReactNode, useEffect, useRef, useState } from 'react';

import Alert from '@/components/dsfr/Alert';
import CopyButton from '@/components/dsfr/CopyButton';
import Loader from '@/components/dsfr/Loader';
import Pagination from '@/components/dsfr/Pagination';
import Select from '@/components/dsfr/Select';
import Table from '@/components/dsfr/Table';
import { Paginated, Uuided } from '@/models/data';
import { PAGINATION_OFFSET_LIMIT_INITIAL_VALUE, PaginationOffsetLimit } from '@/models/table';
import api from '@/utils/api';
import { scrollBelowHeader } from '@/utils/html';
import { getPaginationPage } from '@/utils/pagination';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';

const REFETCH_INTERVAL_OPTIONS = [
    { value: '0', label: 'Désactivé' },
    { value: '5000', label: '5 secondes' },
    { value: '30000', label: '30 secondes' },
    { value: '60000', label: '1 minute' },
    { value: '300000', label: '5 minutes' },
];

const REFETCH_INTERVAL_PRESET_MS = [5000, 30000, 60000, 300000];

const snapToPreset = (interval: number | false): number | false => {
    if (interval === false || interval <= 0) {
        return false;
    }
    return REFETCH_INTERVAL_PRESET_MS.reduce((closest, preset) =>
        Math.abs(preset - interval) < Math.abs(closest - interval) ? preset : closest,
    );
};

const intervalToSelectValue = (interval: number | false): string => (interval === false ? '0' : String(interval));

const selectValueToInterval = (value: string | null): number | false => {
    if (!value || value === '0') {
        return false;
    }
    return Number(value);
};

const LIMITS: (typeof PAGINATION_OFFSET_LIMIT_INITIAL_VALUE.limit)[] = [5, 10, 20, 50];

interface ComponentProps<T_DATA extends Uuided, T_FILTER extends object | undefined> {
    endpoint: string;
    filter?: T_FILTER;
    // the list's filters (`AdminFilters`), above the table
    filters?: ReactNode;
    // `<th scope="col">` cells (or `SortableTh`)
    tableHeader: ReactNode[];
    tableBodyRenderFns: ((item: T_DATA) => React.ReactNode)[];
    // The cells of a footer row under the results (the copy-uuid column excluded).
    tableFooter?: React.ReactNode;
    onItemClick?: (item: T_DATA) => void;
    queryEnabled?: boolean;
    paginated?: boolean;
    layout?: 'fixed' | 'auto';
    // Admin-only: prepends a column with a copy-to-clipboard button for each item's uuid.
    showCopyUuidCol?: boolean;
    getExpandedContent?: (item: T_DATA) => React.ReactNode;
    // When defined, renders the auto-refresh picker; value is the initial cadence (snapped to nearest preset).
    refetchInterval?: number | false;
    // read by screen readers: what the table lists
    caption?: string;
}

const Component = <T_DATA extends Uuided, T_FILTER extends object | undefined>({
    endpoint,
    filter,
    filters,
    tableHeader,
    tableBodyRenderFns,
    tableFooter,
    onItemClick,
    getExpandedContent,
    queryEnabled = true,
    paginated = true,
    layout = 'fixed',
    showCopyUuidCol = false,
    refetchInterval,
    caption = 'Résultats',
}: ComponentProps<T_DATA, T_FILTER>) => {
    const [pagination, setPagination] = useState<PaginationOffsetLimit>(PAGINATION_OFFSET_LIMIT_INITIAL_VALUE);
    const tableRef = useRef<HTMLTableElement>(null);
    const [rowsExpanded, setRowsExpanded] = useState<Set<string>>(new Set());

    const refetchControlShown = refetchInterval !== undefined;
    const [userRefetchInterval, setUserRefetchInterval] = useState<number | false>(() =>
        refetchInterval === undefined ? false : snapToPreset(refetchInterval),
    );

    useEffect(() => {
        setPagination((prev) => ({
            ...prev,
            offset: 0,
            total: undefined,
        }));
    }, [endpoint, filter, pagination.limit]);

    const fetchData = async (signal: AbortSignal, pagination: PaginationOffsetLimit) => {
        if (paginated) {
            const res = await api<Paginated<T_DATA>>(endpoint, {
                params: {
                    ...pagination,
                    ...filter,
                },
                signal,
            });
            setPagination((pagination) => ({
                ...pagination,
                total: res.count,
            }));
            return res.results;
        } else {
            return api<T_DATA[]>(endpoint, {
                params: {
                    ...filter,
                },
                signal,
            });
        }
    };

    const { isLoading, error, data, isFetching, refetch } = useQuery({
        queryKey: [endpoint, pagination.limit, pagination.offset, ...(filter ? Object.values(filter) : [])],
        queryFn: ({ signal }) => fetchData(signal, pagination),
        placeholderData: keepPreviousData,
        enabled: queryEnabled,
        refetchInterval: refetchControlShown ? userRefetchInterval : false,
    });

    const paginationPage = getPaginationPage(pagination);
    const colsCount = tableHeader.length + (showCopyUuidCol ? 1 : 0);
    const rowsInteractive = !!onItemClick || !!getExpandedContent;

    const activateRow = (item: T_DATA) => {
        onItemClick?.(item);

        if (getExpandedContent) {
            setRowsExpanded((prev) => {
                const next = new Set(prev);
                if (next.has(item.uuid)) {
                    next.delete(item.uuid);
                } else {
                    next.add(item.uuid);
                }
                return next;
            });
        }
    };

    let resultsCount: string | null = null;
    if (paginated && pagination.total != null) {
        resultsCount = `${pagination.total} résultat${pagination.total > 1 ? 's' : ''}`;
    } else if (!paginated && data) {
        resultsCount = `${data.length} résultat${data.length > 1 ? 's' : ''}`;
    }

    const header = (
        <>
            <p className="fr-table__detail" aria-live="polite">
                {resultsCount}
            </p>
            <div className={classes.tools}>
                {refetchControlShown ? (
                    <Select
                        className={classes['refetch-select']}
                        label="Rafraîchissement auto"
                        options={REFETCH_INTERVAL_OPTIONS}
                        value={intervalToSelectValue(userRefetchInterval)}
                        onChange={(value) => setUserRefetchInterval(selectValueToInterval(value))}
                    />
                ) : null}
                <button
                    type="button"
                    className={clsx(
                        'fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-refresh-line',
                        isFetching && classes.spinning,
                    )}
                    onClick={() => refetch({ cancelRefetch: true })}
                >
                    Actualiser
                </button>
            </div>
        </>
    );

    return (
        <>
            {filters}

            {error ? (
                <Alert type="error" title="La liste n’a pas pu être chargée" className="fr-mb-3w" role="alert">
                    {error.message}
                </Alert>
            ) : null}

            {queryEnabled ? (
                <Table
                    caption={caption}
                    header={header}
                    busy={isFetching && !isLoading && !refetchControlShown}
                    tableRef={tableRef}
                    className={clsx(classes.table, layout === 'fixed' && classes.fixed)}
                    footerStart={
                        paginated ? (
                            <Select
                                className={classes['limit-select']}
                                label="Lignes par page"
                                options={LIMITS.map((limit) => ({ value: String(limit), label: String(limit) }))}
                                value={String(pagination.limit)}
                                onChange={(limit) =>
                                    setPagination((prev) => ({
                                        ...prev,
                                        limit: Number(limit) as PaginationOffsetLimit['limit'],
                                    }))
                                }
                            />
                        ) : null
                    }
                    footerMiddle={
                        paginated && paginationPage && paginationPage.totalPages > 1 ? (
                            <Pagination
                                page={paginationPage.currentPage}
                                totalPages={paginationPage.totalPages}
                                onChange={(page: number) => {
                                    setPagination((prev) => ({
                                        ...prev,
                                        offset: (page - 1) * prev.limit,
                                    }));
                                    scrollBelowHeader(tableRef.current);
                                }}
                            />
                        ) : null
                    }
                >
                    {showCopyUuidCol ? (
                        // fixed layout sizes columns from here: a width on the th alone is ignored
                        <colgroup>
                            <col className={classes['copy-col']} />
                            {tableHeader.map((_, index) => (
                                <col key={index} />
                            ))}
                        </colgroup>
                    ) : null}
                    <thead>
                        <tr>
                            {showCopyUuidCol ? (
                                <th scope="col">
                                    <span className="fr-sr-only">Identifiant</span>
                                </th>
                            ) : null}
                            {tableHeader}
                        </tr>
                    </thead>

                    <tbody>
                        {isLoading ? (
                            <tr>
                                <td colSpan={colsCount}>
                                    <Loader block />
                                </td>
                            </tr>
                        ) : null}
                        {data?.length === 0 ? (
                            <tr>
                                <td className={clsx('empty-results-cell', classes.empty)} colSpan={colsCount}>
                                    Aucun résultat
                                </td>
                            </tr>
                        ) : null}
                        {data?.map((item) => (
                            <React.Fragment key={item.uuid}>
                                <tr
                                    className={clsx(rowsInteractive && classes['row-clickable'])}
                                    aria-expanded={getExpandedContent ? rowsExpanded.has(item.uuid) : undefined}
                                    // keyboard: Enter on the row itself, not on a button or link inside it
                                    tabIndex={rowsInteractive ? 0 : undefined}
                                    onKeyDown={
                                        rowsInteractive
                                            ? (event) => {
                                                  if (event.key === 'Enter' && event.target === event.currentTarget) {
                                                      activateRow(item);
                                                  }
                                              }
                                            : undefined
                                    }
                                >
                                    {showCopyUuidCol ? (
                                        <td>
                                            <CopyButton value={item.uuid} />
                                        </td>
                                    ) : null}
                                    {tableBodyRenderFns.map((renderFn, cellIndex) => (
                                        <td
                                            key={cellIndex}
                                            onClick={rowsInteractive ? () => activateRow(item) : undefined}
                                        >
                                            {renderFn(item)}
                                        </td>
                                    ))}
                                </tr>
                                {rowsExpanded.has(item.uuid) ? (
                                    <tr className={classes.expanded}>
                                        <td colSpan={colsCount}>{getExpandedContent && getExpandedContent(item)}</td>
                                    </tr>
                                ) : null}
                            </React.Fragment>
                        ))}
                    </tbody>
                    {tableFooter && data?.length ? (
                        <tfoot className={classes.footer}>
                            <tr>
                                {showCopyUuidCol ? <td /> : null}
                                {tableFooter}
                            </tr>
                        </tfoot>
                    ) : null}
                </Table>
            ) : (
                <p className={classes.placeholder}>Vos données vont s&apos;afficher ici.</p>
            )}
        </>
    );
};

export default Component;
