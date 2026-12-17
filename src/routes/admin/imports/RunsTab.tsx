import React from 'react';

import { dataDeploymentEndpoints } from '@/api/endpoints/admin';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import Input from '@/components/dsfr/Input';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { DataDeploymentRun } from '@/models/data-deployment';
import { isValid, parse } from 'date-fns';
import isEqual from 'lodash/isEqual';
import DeployDataButton from './DeployDataButton';
import { BatchesTable, ZaeLayersTable } from './DeploymentTables';
import classes from './index.module.scss';
import { RowToggle, SearchInput } from './shared';
import { GEOZONE_SEARCH_MATCHES } from './utils';

interface DataFilter {
    q: string;
    batchCreatedAtMin: string;
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    batchCreatedAtMin: '',
};

const ExpandedContent: React.FC<{ run: DataDeploymentRun }> = ({ run }) => (
    <div className={classes.expanded}>
        <DeployDataButton
            endpoint={dataDeploymentEndpoints.run(run.uuid)}
            targetName={run.geozoneName}
            batches={run.batches}
            zaeLayers={run.zaeLayers}
        />
        <BatchesTable
            batches={run.batches}
            batchEndpoint={(batchId) => dataDeploymentEndpoints.runBatch(run.uuid, batchId)}
        />
        <ZaeLayersTable
            zaeLayers={run.zaeLayers}
            zaeEndpoint={(zaeId) => dataDeploymentEndpoints.runZae(run.uuid, zaeId)}
        />
    </div>
);

const Component: React.FC = () => {
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    // a hand-edited URL (?batchCreatedAtMin=foo) is shown empty rather than fed to the date field
    const batchCreatedAtMinValid =
        !!filter.batchCreatedAtMin && isValid(parse(filter.batchCreatedAtMin, 'yyyy-MM-dd', new Date()));

    return (
        <DataTable<DataDeploymentRun, DataFilter>
            endpoint={dataDeploymentEndpoints.list}
            filter={filter}
            layout="auto"
            caption="Runs"
            filters={
                <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                    <SearchInput
                        label="Rechercher une collectivité, un batch, un id"
                        matches={[
                            ...GEOZONE_SEARCH_MATCHES,
                            'nom ou url de fond de carte d’un batch',
                            'id de run, de batch ou de plan',
                        ]}
                        value={filter.q}
                        onChange={(q) => setFilter((filter) => ({ ...filter, q }))}
                    />
                    <Input
                        label="Date de création (minimum)"
                        hint="Runs ayant un batch créé depuis cette date"
                        type="date"
                        value={batchCreatedAtMinValid ? filter.batchCreatedAtMin : ''}
                        onChange={(event) => {
                            // the native field gives "YYYY-MM-DD", or '' while incomplete or cleared
                            const value = event.currentTarget.value;
                            setFilter((filter) => ({
                                ...filter,
                                batchCreatedAtMin:
                                    value && isValid(parse(value, 'yyyy-MM-dd', new Date())) ? value : '',
                            }));
                        }}
                    />
                </AdminFilters>
            }
            tableHeader={[
                <th scope="col" key="createdAt">
                    Date création
                </th>,
                <th scope="col" key="run">
                    Run
                </th>,
                <th scope="col" key="runIds">
                    Ids run
                </th>,
                <th scope="col" key="actions">
                    <span className="fr-sr-only">Détail</span>
                </th>,
            ]}
            tableBodyRenderFns={[
                // createdAt is MAX(run.created_at) and can be null — guard like the nested rows do
                (item: DataDeploymentRun) => (item.createdAt ? <DateCell date={item.createdAt} /> : '—'),
                (item: DataDeploymentRun) => item.geozoneName ?? '—',
                (item: DataDeploymentRun) => item.runIds.join(', '),
                () => <RowToggle label="Afficher les batches et zones à enjeux" />,
            ]}
            getExpandedContent={(item: DataDeploymentRun) => <ExpandedContent run={item} />}
        />
    );
};

export default Component;
