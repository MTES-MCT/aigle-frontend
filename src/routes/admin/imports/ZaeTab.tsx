import React from 'react';

import { dataDeploymentEndpoints } from '@/api/endpoints/admin';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { DataDeploymentZaeGroup } from '@/models/data-deployment';
import { ZaeLayersTable } from './DeploymentTables';
import classes from './index.module.scss';
import { RowToggle, SearchInput } from './shared';

interface DataFilter {
    q: string;
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
};

const ExpandedContent: React.FC<{ group: DataDeploymentZaeGroup }> = ({ group }) => (
    <div className={classes.expanded}>
        <ZaeLayersTable
            title=""
            zaeLayers={group.zaeLayers}
            zaeEndpoint={(zaeId) =>
                group.geozoneId ? dataDeploymentEndpoints.runZae(String(group.geozoneId), zaeId) : null
            }
        />
    </div>
);

const Component: React.FC = () => {
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <DataTable<DataDeploymentZaeGroup, DataFilter>
            endpoint={dataDeploymentEndpoints.zae}
            filter={filter}
            layout="auto"
            caption="Zones à enjeux par département"
            filters={
                <AdminFilters active={!!filter.q}>
                    <SearchInput
                        label="Rechercher une zone à enjeux, un département, un id"
                        matches={[
                            'nom de la zone à enjeux',
                            'type (code ou libellé, ex. « inondables »)',
                            'id de la zone à enjeux',
                            'nom ou code du département (toutes ses zones)',
                        ]}
                        value={filter.q}
                        onChange={(q) => setFilter((filter) => ({ ...filter, q }))}
                    />
                </AdminFilters>
            }
            tableHeader={[
                <th scope="col" key="departmentCode">
                    Code département
                </th>,
                <th scope="col" key="departmentName">
                    Département
                </th>,
                <th scope="col" key="count">
                    Zones à enjeux
                </th>,
                <th scope="col" key="actions">
                    <span className="fr-sr-only">Détail</span>
                </th>,
            ]}
            tableBodyRenderFns={[
                (item: DataDeploymentZaeGroup) => item.departmentCode,
                // null when the department isn't in the app yet — its zae can't be deployed
                (item: DataDeploymentZaeGroup) => item.departmentName ?? '—',
                (item: DataDeploymentZaeGroup) => item.zaeLayers.length,
                () => <RowToggle label="Afficher les zones à enjeux" />,
            ]}
            getExpandedContent={(item: DataDeploymentZaeGroup) => <ExpandedContent group={item} />}
        />
    );
};

export default Component;
