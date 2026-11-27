import React, { useRef, useState } from 'react';

import Pagination from '@/components/dsfr/Pagination';
import Select from '@/components/dsfr/Select';
import Table, { SortOrder, TableSortHeader } from '@/components/dsfr/Table';
import Loader from '@/components/ui/Loader';
import OptionalText from '@/components/ui/OptionalText';
import { ParcelListItem } from '@/models/parcel';
import DetectionCountCell from '@/routes/Table/DetectionCountCell';
import TagsCell from '@/routes/Table/TagsCell';
import { usePaginatedList } from '@/routes/Table/usePaginatedList';
import { TableOrder } from '@/routes/Table/utils';
import { DETECTION_CONTROL_STATUSES_BADGE_CLASSES, DETECTION_CONTROL_STATUSES_NAMES_MAP } from '@/utils/constants';
import { formatBigInt, formatParcel } from '@/utils/format';
import { scrollBelowHeader } from '@/utils/html';
import { getPaginationPage } from '@/utils/pagination';
import clsx from 'clsx';
import classes from './index.module.scss';

const LIMITS = [5, 10, 20, 50];

export type ParcelsSortField = 'detectionsCount' | 'parcel';

export type ParcelsOrder = TableOrder<ParcelsSortField>;

interface ComponentProps<T_FILTER extends object> {
    endpoint: string;
    filter: T_FILTER;
    queryEnabled: boolean;
    // shown in place of the table while the list has nothing to query
    placeholder: React.ReactNode;
    initialLimit: number;
    order?: ParcelsOrder;
    onOrderChange: (field: ParcelsSortField, sortOrder?: SortOrder) => void;
    getExpandedContent: (item: ParcelListItem) => React.ReactNode;
    // a row the user expands (collapses are not reported), with its 1-based rank in the whole list
    onRowExpand: (item: ParcelListItem, rank: number) => void;
    onDataSettled: (items: ParcelListItem[]) => void;
}

const COLS_COUNT = 6;

const Component = <T_FILTER extends object>({
    endpoint,
    filter,
    queryEnabled,
    placeholder,
    initialLimit,
    order,
    onOrderChange,
    getExpandedContent,
    onRowExpand,
    onDataSettled,
}: ComponentProps<T_FILTER>) => {
    const tableRef = useRef<HTMLTableElement>(null);
    const [rowsExpanded, setRowsExpanded] = useState<Set<string>>(new Set());
    const { data, isLoading, isFetching, error, pagination, setPagination } = usePaginatedList<
        ParcelListItem,
        T_FILTER
    >(endpoint, filter, { initialLimit, enabled: queryEnabled, onDataSettled, refetchOnWindowFocus: true });

    const paginationPage = getPaginationPage(pagination);

    const toggleRow = (item: ParcelListItem, index: number) => {
        // read here, not in the updater: StrictMode runs updaters twice
        if (!rowsExpanded.has(item.uuid)) {
            onRowExpand(item, pagination.offset + index + 1);
        }
        setRowsExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(item.uuid)) {
                next.delete(item.uuid);
            } else {
                next.add(item.uuid);
            }
            return next;
        });
    };

    if (!queryEnabled) {
        return placeholder;
    }

    if (isLoading) {
        return <Loader className={classes.loader} />;
    }

    // nothing to page through while every row fits on the smallest page
    const paginated = (pagination.total ?? 0) > LIMITS[0];

    return (
        <>
            {error ? (
                <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w" role="alert">
                    <p>{error.message}</p>
                </div>
            ) : null}

            <Table
                caption="Parcelles du périmètre"
                tableRef={tableRef}
                busy={isFetching}
                className={classes.table}
                header={
                    <p className="fr-table__detail">
                        {pagination.total != null
                            ? `${formatBigInt(pagination.total)} ${pagination.total > 1 ? 'parcelles' : 'parcelle'}`
                            : null}
                    </p>
                }
                footerStart={
                    paginated ? (
                        <Select
                            label="Nombre de lignes par page"
                            labelHidden
                            className={classes['limit-select']}
                            value={String(pagination.limit)}
                            options={LIMITS.map((limit) => ({
                                value: String(limit),
                                label: `${limit} lignes par page`,
                            }))}
                            onChange={(limit) => setPagination((prev) => ({ ...prev, limit: Number(limit) }))}
                        />
                    ) : null
                }
                footerMiddle={
                    paginationPage && paginationPage.totalPages > 1 ? (
                        <Pagination
                            page={paginationPage.currentPage}
                            totalPages={paginationPage.totalPages}
                            onChange={(page) => {
                                setPagination((prev) => ({ ...prev, offset: (page - 1) * prev.limit }));
                                scrollBelowHeader(tableRef.current);
                            }}
                        />
                    ) : null
                }
            >
                <thead>
                    <tr>
                        <th scope="col">Commune</th>
                        <TableSortHeader
                            sortOrder={order?.field === 'parcel' ? order.sortOrder : undefined}
                            onOrderChange={(sortOrder) => onOrderChange('parcel', sortOrder)}
                        >
                            Parcelle
                        </TableSortHeader>
                        <th scope="col">
                            <span className={classes.nowrap}>Zones à enjeux</span>
                        </th>
                        <TableSortHeader
                            sortOrder={order?.field === 'detectionsCount' ? order.sortOrder : undefined}
                            onOrderChange={(sortOrder) => onOrderChange('detectionsCount', sortOrder)}
                        >
                            Objets
                        </TableSortHeader>
                        <th scope="col">Contrôle</th>
                        <th scope="col">
                            <span className="fr-sr-only">Objets de la parcelle</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {data?.length === 0 ? (
                        <tr>
                            <td colSpan={COLS_COUNT}>Aucune parcelle ne correspond à ces filtres.</td>
                        </tr>
                    ) : null}
                    {data?.map((item, index) => {
                        const expanded = rowsExpanded.has(item.uuid);
                        const parcelLabel = formatParcel(item, false);
                        const toggleLabel = expanded
                            ? `Masquer les objets de la parcelle ${parcelLabel}`
                            : `Afficher les objets de la parcelle ${parcelLabel}`;
                        const detailsId = `parcel-detections-${item.uuid}`;

                        return (
                            <React.Fragment key={item.uuid}>
                                <tr className={classes.row} onClick={() => toggleRow(item, index)}>
                                    <td>
                                        <OptionalText text={`${item.commune.name} (${item.commune.code})`} />
                                    </td>
                                    <td>
                                        <span className="fr-cell__title">{parcelLabel}</span>
                                        <span className={clsx('fr-cell__desc', classes['parcel-id'])}>
                                            {item.idParcellaire}
                                        </span>
                                    </td>
                                    <td>
                                        <TagsCell labels={item.zoneNames} />
                                    </td>
                                    <td>
                                        <DetectionCountCell
                                            count={item.detectionsCount}
                                            countsByObjectType={item.detectionsCountByObjectType}
                                        />
                                    </td>
                                    <td>
                                        {/* where the parcel stands: one badge per control status of its objects */}
                                        <ul className={classes.statuses}>
                                            {/* absent while the API is one deploy behind */}
                                            {(item.controlStatuses ?? []).map(({ status, count }) => (
                                                <li key={status}>
                                                    <p
                                                        className={clsx(
                                                            'fr-badge fr-badge--sm fr-badge--no-icon',
                                                            DETECTION_CONTROL_STATUSES_BADGE_CLASSES[status],
                                                        )}
                                                    >
                                                        {DETECTION_CONTROL_STATUSES_NAMES_MAP[status]}
                                                        {(item.controlStatuses ?? []).length > 1 ? ` · ${count}` : ''}
                                                    </p>
                                                </li>
                                            ))}
                                        </ul>
                                    </td>
                                    <td className="fr-cell--right">
                                        <button
                                            type="button"
                                            className={clsx(
                                                'fr-btn fr-btn--tertiary-no-outline fr-btn--sm',
                                                expanded ? 'fr-icon-arrow-up-s-line' : 'fr-icon-arrow-down-s-line',
                                            )}
                                            title={toggleLabel}
                                            aria-expanded={expanded}
                                            aria-controls={expanded ? detailsId : undefined}
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                toggleRow(item, index);
                                            }}
                                        >
                                            {toggleLabel}
                                        </button>
                                    </td>
                                </tr>
                                {expanded ? (
                                    <tr id={detailsId} className={classes['details-row']}>
                                        <td colSpan={COLS_COUNT}>
                                            <div className={classes['details-content']}>{getExpandedContent(item)}</div>
                                        </td>
                                    </tr>
                                ) : null}
                            </React.Fragment>
                        );
                    })}
                </tbody>
            </Table>
        </>
    );
};

export default Component;
