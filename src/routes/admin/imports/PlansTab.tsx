import React from 'react';

import { dataDeploymentEndpoints } from '@/api/endpoints/admin';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { DataDeploymentPlan } from '@/models/data-deployment';
import clsx from 'clsx';
import DeployDataButton from './DeployDataButton';
import { BatchesTable, NestedTable, Section, ZaeLayersTable } from './DeploymentTables';
import classes from './index.module.scss';
import { DeployStatusBadge, RowToggle, SearchInput } from './shared';
import { GEOZONE_SEARCH_MATCHES } from './utils';

interface DataFilter {
    q: string;
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
};

// ML pipeline statuses (plan and run); an unknown one is shown as is
const PIPELINE_STATUS: Record<string, { label: string; className: string }> = {
    pending: { label: 'En attente', className: 'fr-badge--no-icon' },
    running: { label: 'En cours', className: 'fr-badge--info' },
    done: { label: 'Terminé', className: 'fr-badge--success' },
    error: { label: 'Erreur', className: 'fr-badge--error' },
    failed: { label: 'Erreur', className: 'fr-badge--error' },
};

const PipelineStatusBadge: React.FC<{ status: string | null }> = ({ status }) => {
    if (!status) {
        return '—';
    }
    const known = PIPELINE_STATUS[status.toLowerCase()];
    return (
        <p className={clsx('fr-badge fr-badge--sm', known?.className ?? 'fr-badge--no-icon')}>
            {known?.label ?? status}
        </p>
    );
};

const PLAN_TYPES: Record<string, string> = {
    detection: 'Détection',
    segmentation: 'Segmentation',
};

const GEOZONE_TYPES: Record<string, string> = {
    COMMUNE: 'Commune',
    EPCI: 'EPCI',
    DEPARTMENT: 'Département',
};

const GeozoneCell: React.FC<{ plan: DataDeploymentPlan }> = ({ plan }) =>
    plan.geozoneName ? (
        <>
            <p className="fr-text--sm fr-mb-0">
                {plan.geozoneName} {plan.geozoneCode ? `(${plan.geozoneCode})` : null}
            </p>
            {plan.geozoneType ? (
                <p className={clsx('fr-text--xs fr-mb-0', classes.muted)}>
                    {GEOZONE_TYPES[plan.geozoneType] ?? plan.geozoneType}
                </p>
            ) : null}
        </>
    ) : (
        <>
            <p className="fr-text--sm fr-mb-0">{plan.geozoneCode ?? '—'}</p>
            <p className={clsx('fr-text--xs fr-mb-0', classes.muted)}>Absente de l’application</p>
        </>
    );

const RunsTable: React.FC<{ plan: DataDeploymentPlan }> = ({ plan }) => (
    <Section
        title="Runs"
        empty="Aucun run : le plan n’a pas encore été traité par le pipeline."
        isEmpty={plan.runs.length === 0}
    >
        <NestedTable caption="Runs" widths={[classes['id-col'], undefined, undefined, undefined, undefined, undefined]}>
            <thead>
                <tr>
                    <th scope="col">Id</th>
                    <th scope="col">Date création</th>
                    <th scope="col">Run</th>
                    <th scope="col">Type</th>
                    <th scope="col">Année image</th>
                    <th scope="col">Statut</th>
                </tr>
            </thead>
            <tbody>
                {plan.runs.map((run) => (
                    <tr key={run.id}>
                        <td>{run.id}</td>
                        <td>{run.createdAt ? <DateCell date={run.createdAt} /> : '—'}</td>
                        <td className={classes.url}>{run.name ?? '—'}</td>
                        <td>{run.type ?? '—'}</td>
                        <td>{run.year ?? '—'}</td>
                        <td>
                            <PipelineStatusBadge status={run.status} />
                        </td>
                    </tr>
                ))}
            </tbody>
        </NestedTable>
    </Section>
);

const ExpandedContent: React.FC<{ plan: DataDeploymentPlan }> = ({ plan }) => {
    const geozoneId = plan.geozoneId === null ? null : String(plan.geozoneId);

    return (
        <div className={classes.expanded}>
            <DeployDataButton
                label="Déployer le plan"
                endpoint={geozoneId ? dataDeploymentEndpoints.runPlan(plan.id) : null}
                unavailableReason={`Aucune collectivité de l’application ne correspond au code ${plan.geozoneCode ?? '—'}`}
                targetName={plan.geozoneName}
                batches={plan.batches}
                zaeLayers={plan.zaeLayers}
            />
            <RunsTable plan={plan} />
            <BatchesTable
                batches={plan.batches}
                batchEndpoint={(batchId) => (geozoneId ? dataDeploymentEndpoints.runBatch(geozoneId, batchId) : null)}
                pickGeozoneEndpoint={dataDeploymentEndpoints.runBatchOnGeozone}
                geozoneName={plan.geozoneName}
            />
            <ZaeLayersTable
                title={plan.departmentName ? `Zones à enjeux (${plan.departmentName})` : undefined}
                zaeLayers={plan.zaeLayers}
                zaeEndpoint={(zaeId) => (geozoneId ? dataDeploymentEndpoints.runZae(geozoneId, zaeId) : null)}
            />
        </div>
    );
};

const Component: React.FC = () => {
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <DataTable<DataDeploymentPlan, DataFilter>
            endpoint={dataDeploymentEndpoints.plans}
            filter={filter}
            layout="auto"
            caption="Plans"
            filters={
                <AdminFilters active={!!filter.q}>
                    <SearchInput
                        label="Rechercher un plan, une collectivité, un id"
                        matches={[
                            ...GEOZONE_SEARCH_MATCHES,
                            'id du plan, de ses runs ou de ses batches',
                            'nom de run ou de batch',
                            'type (detection, segmentation) ou statut du plan',
                        ]}
                        value={filter.q}
                        onChange={(q) => setFilter((filter) => ({ ...filter, q }))}
                    />
                </AdminFilters>
            }
            tableHeader={[
                <th scope="col" key="id">
                    Id
                </th>,
                <th scope="col" key="createdAt">
                    Date création
                </th>,
                <th scope="col" key="geozone">
                    Collectivité
                </th>,
                <th scope="col" key="department">
                    Département
                </th>,
                <th scope="col" key="type">
                    Type
                </th>,
                <th scope="col" key="status">
                    Statut plan
                </th>,
                <th scope="col" key="runs">
                    Runs
                </th>,
                <th scope="col" key="deployStatus">
                    Statut déploiement
                </th>,
                <th scope="col" key="actions">
                    <span className="fr-sr-only">Détail</span>
                </th>,
            ]}
            tableBodyRenderFns={[
                (item: DataDeploymentPlan) => item.id,
                (item: DataDeploymentPlan) => <DateCell date={item.createdAt} />,
                (item: DataDeploymentPlan) => <GeozoneCell plan={item} />,
                (item: DataDeploymentPlan) =>
                    item.departmentCode ? `${item.departmentName ?? ''} (${item.departmentCode})`.trim() : '—',
                (item: DataDeploymentPlan) => (item.type ? PLAN_TYPES[item.type] ?? item.type : '—'),
                (item: DataDeploymentPlan) => <PipelineStatusBadge status={item.status} />,
                (item: DataDeploymentPlan) => item.runs.length,
                (item: DataDeploymentPlan) => <DeployStatusBadge status={item.deployStatus} />,
                () => <RowToggle label="Afficher les runs, batches et zones à enjeux" />,
            ]}
            getExpandedContent={(item: DataDeploymentPlan) => <ExpandedContent plan={item} />}
        />
    );
};

export default Component;
