import React, { useState } from 'react';

import { tileSetEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import BulkImportExportButtons from '@/components/admin/BulkImportExport';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import DataTable from '@/components/DataTable';
import Alert from '@/components/dsfr/Alert';
import CheckboxGroup from '@/components/dsfr/CheckboxGroup';
import Input from '@/components/dsfr/Input';
import Tooltip from '@/components/dsfr/Tooltip';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { TileSetDetail, TileSetScheme, tileSetSchemes, TileSetStatus, tileSetStatuses } from '@/models/tile-set';
import { tileSetBulkConfig } from '@/routes/admin/tile-set/TileSetList/bulkConfig';
import { DEFAULT_DATETIME_FORMAT, TILE_SET_STATUSES_NAMES_MAP, TILE_SET_TYPES_NAMES_MAP } from '@/utils/constants';
import { formatDateOnly } from '@/utils/format';
import { format } from 'date-fns';
import isEqual from 'lodash/isEqual';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface DataFilter {
    q: string;
    statuses: TileSetStatus[];
    schemes: TileSetScheme[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    statuses: [...tileSetStatuses].sort(),
    schemes: [...tileSetSchemes].sort(),
};

const Component: React.FC = () => {
    const { navigate, buildPath } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);
    const [orderInfoShown, setOrderInfoShown] = useState(true);

    return (
        <LayoutAdminBase
            title="Liste des fonds de carte"
            actions={
                <>
                    <BulkImportExportButtons config={tileSetBulkConfig} exportParams={filter} />
                    <Link className="fr-btn fr-btn--icon-left fr-icon-add-line" to={buildPath('/admin/tile-sets/form')}>
                        Ajouter un fond de carte
                    </Link>
                </>
            }
        >
            {orderInfoShown ? (
                <Alert
                    type="info"
                    title="Ordre d'affichage des couches"
                    className="fr-mb-3w"
                    onClose={() => setOrderInfoShown(false)}
                >
                    <p>
                        Les fonds de carte sont ordonnés selon leur types dans l&apos;ordre suivant (de plus au fond au
                        premier plan): {TILE_SET_TYPES_NAMES_MAP.BACKGROUND}, {TILE_SET_TYPES_NAMES_MAP.PARTIAL},{' '}
                        {TILE_SET_TYPES_NAMES_MAP.INDICATIVE}
                    </p>
                    <p>
                        Les couches du même type sont ensuite ordonnées du plus ancien (au fond) au plus récent (au
                        premier plan).
                    </p>
                </Alert>
            ) : null}
            <DataTable<TileSetDetail, DataFilter>
                endpoint={tileSetEndpoints.list}
                showCopyUuidCol
                filter={filter}
                caption="Fonds de carte"
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher un fond de carte"
                            type="search"
                            placeholder="Nom ou URL"
                            value={filter.q}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    q: value,
                                }));
                            }}
                        />

                        <CheckboxGroup<TileSetStatus>
                            legend="Statut"
                            size="sm"
                            value={filter.statuses}
                            options={tileSetStatuses.map((status) => ({
                                value: status,
                                label: TILE_SET_STATUSES_NAMES_MAP[status],
                            }))}
                            onChange={(statuses) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    statuses: [...statuses].sort(),
                                }));
                            }}
                        />

                        <CheckboxGroup<TileSetScheme>
                            legend="Schemes"
                            size="sm"
                            value={filter.schemes}
                            options={tileSetSchemes.map((scheme) => ({ value: scheme, label: scheme }))}
                            onChange={(schemes) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    schemes: [...schemes].sort(),
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="id">
                        ID
                    </th>,
                    <th scope="col" key="date">
                        Date
                    </th>,
                    <th scope="col" key="name">
                        Nom
                    </th>,
                    <th scope="col" key="type">
                        Type
                    </th>,
                    <th scope="col" key="status">
                        Statut
                    </th>,
                    <th scope="col" key="scheme">
                        Scheme
                    </th>,
                    <th scope="col" key="url">
                        URL
                    </th>,
                    <th scope="col" key="infosImport">
                        Infos import
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: TileSetDetail) => item.id,
                    (item: TileSetDetail) => formatDateOnly(item.date),
                    (item: TileSetDetail) => item.name,
                    (item: TileSetDetail) => TILE_SET_TYPES_NAMES_MAP[item.tileSetType],
                    (item: TileSetDetail) => TILE_SET_STATUSES_NAMES_MAP[item.tileSetStatus],
                    (item: TileSetDetail) => item.tileSetScheme,
                    (item: TileSetDetail) => (
                        <Tooltip label={<span className={classes.url}>{item.url}</span>}>
                            <Link
                                className="fr-link fr-link--sm"
                                onClick={(e) => e.stopPropagation()}
                                to={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                URL
                            </Link>
                        </Tooltip>
                    ),
                    (item: TileSetDetail) => {
                        if (!item.lastImportEndedAt && !item.lastImportStartedAt) {
                            return <span className={classes.none}>Aucun</span>;
                        }

                        if (item.lastImportStartedAt && !item.lastImportEndedAt) {
                            return <>En cours, débuté le {format(item.lastImportStartedAt, DEFAULT_DATETIME_FORMAT)}</>;
                        }

                        if (item.lastImportStartedAt && item.lastImportEndedAt) {
                            return (
                                <>Dernier import terminé le {format(item.lastImportEndedAt, DEFAULT_DATETIME_FORMAT)}</>
                            );
                        }
                    },
                ]}
                onItemClick={({ uuid }) => navigate(`/admin/tile-sets/form/${uuid}`)}
            />
        </LayoutAdminBase>
    );
};

export default Component;
