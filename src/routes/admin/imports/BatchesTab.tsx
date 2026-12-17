import React from 'react';

import { dataDeploymentEndpoints } from '@/api/endpoints/admin';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { DataDeploymentBatchItem } from '@/models/data-deployment';
import classes from './index.module.scss';
import { DeployStatusBadge, ItemDeployButton, SearchInput } from './shared';
import { GEOZONE_SEARCH_MATCHES } from './utils';

interface DataFilter {
    q: string;
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
};

const Component: React.FC = () => {
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <DataTable<DataDeploymentBatchItem, DataFilter>
            endpoint={dataDeploymentEndpoints.batches}
            filter={filter}
            layout="auto"
            caption="Batches"
            filters={
                <AdminFilters active={!!filter.q}>
                    <SearchInput
                        label="Rechercher un batch, une collectivité, un id"
                        matches={['nom du batch', 'id de batch, de run ou de plan', ...GEOZONE_SEARCH_MATCHES]}
                        value={filter.q}
                        onChange={(q) => setFilter((filter) => ({ ...filter, q }))}
                    />
                </AdminFilters>
            }
            tableHeader={[
                <th scope="col" key="id">
                    Id
                </th>,
                <th scope="col" key="runId">
                    Id run
                </th>,
                <th scope="col" key="createdAt">
                    Date création
                </th>,
                <th scope="col" key="name">
                    Batch
                </th>,
                <th scope="col" key="year">
                    Année
                </th>,
                <th scope="col" key="geozone">
                    Collectivité
                </th>,
                <th scope="col" key="tilesUrl">
                    Fond de carte
                </th>,
                <th scope="col" key="status">
                    Statut déploiement
                </th>,
                <th scope="col" key="actions">
                    <span className="fr-sr-only">Actions</span>
                </th>,
            ]}
            tableBodyRenderFns={[
                (item: DataDeploymentBatchItem) => item.id,
                (item: DataDeploymentBatchItem) => item.runId ?? '—',
                (item: DataDeploymentBatchItem) => (item.createdAt ? <DateCell date={item.createdAt} /> : '—'),
                (item: DataDeploymentBatchItem) => item.name ?? '—',
                (item: DataDeploymentBatchItem) => item.year ?? '—',
                (item: DataDeploymentBatchItem) => item.geozoneName ?? '—',
                (item: DataDeploymentBatchItem) =>
                    item.tilesUrl ? (
                        <a
                            className={`fr-link fr-link--sm ${classes.url}`}
                            href={item.tilesUrl}
                            target="_blank"
                            rel="noreferrer"
                        >
                            {item.tilesUrl}
                        </a>
                    ) : (
                        '—'
                    ),
                (item: DataDeploymentBatchItem) => <DeployStatusBadge status={item.deployStatus} />,
                (item: DataDeploymentBatchItem) => (
                    <div className={classes['row-actions']}>
                        <ItemDeployButton
                            endpoint={
                                item.geozoneId
                                    ? dataDeploymentEndpoints.runBatch(String(item.geozoneId), item.id)
                                    : null
                            }
                            pickGeozoneEndpoint={dataDeploymentEndpoints.runBatchOnGeozone(item.id)}
                            geozoneName={item.geozoneName}
                            kind="batch"
                            name={item.name}
                            year={item.year}
                            deployable={item.deployStatus === 'NOT_DEPLOYED'}
                        />
                    </div>
                ),
            ]}
        />
    );
};

export default Component;
