import React from 'react';

import { deployedDataEndpoints } from '@/api/endpoints';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import Input from '@/components/dsfr/Input';
import NumberInput from '@/components/dsfr/NumberInput';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { DeployedDataDepartmentSummary } from '@/models/deployed-data';
import isEqual from 'lodash/isEqual';
import classes from './index.module.scss';

interface DataFilter {
    q: string;
    minCommuneDetections: string;
}

// Communes below this many detections are hidden by default (noise reduction).
const DEFAULT_MIN_COMMUNE_DETECTIONS = '50';

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    minCommuneDetections: DEFAULT_MIN_COMMUNE_DETECTIONS,
};

const Component: React.FC = () => {
    const { navigate } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <LayoutAdminBase title="Données déployées">
            <DataTable<DeployedDataDepartmentSummary, DataFilter>
                endpoint={deployedDataEndpoints.list}
                showCopyUuidCol
                filter={filter}
                paginated={false}
                layout="auto"
                caption="Départements déployés"
                // Navigate (instead of <Link>) so the active filter stays on the URL and is
                // carried onto the detail page (which reads minCommuneDetections from it).
                onItemClick={({ uuid }) => navigate(`/admin/deployed-data/${uuid}`)}
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher un département"
                            type="search"
                            value={filter.q}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    q: value,
                                }));
                            }}
                        />
                        <NumberInput
                            label="Détections minimum par commune"
                            hint="Exclut les communes en-dessous de ce seuil (ex : 50)"
                            placeholder="0"
                            min={0}
                            allowDecimal={false}
                            value={filter.minCommuneDetections}
                            onChange={(value) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    minCommuneDetections: value === '' ? '' : String(value),
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="name">
                        Département
                    </th>,
                    <th scope="col" key="communes" className={classes.number}>
                        Nombre de communes déployées
                    </th>,
                    <th scope="col" key="users" className={classes.number}>
                        Nombre d&apos;utilisateurs
                    </th>,
                    <th scope="col" key="tileSets">
                        Fonds de carte
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: DeployedDataDepartmentSummary) => <strong>{item.name}</strong>,
                    (item: DeployedDataDepartmentSummary) => (
                        <span className={classes.number}>{item.communesWithDetectionsCount}</span>
                    ),
                    (item: DeployedDataDepartmentSummary) => <span className={classes.number}>{item.usersCount}</span>,
                    (item: DeployedDataDepartmentSummary) =>
                        item.tileSetYears.length ? (
                            <ul className={classes.years}>
                                {item.tileSetYears.map((year) => (
                                    <li key={year}>
                                        <p className="fr-badge fr-badge--sm fr-badge--no-icon">{year}</p>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <span className={classes.muted}>—</span>
                        ),
                ]}
            />
        </LayoutAdminBase>
    );
};

export default Component;
