import React from 'react';

import DateCell from '@/components/admin/DateCell';
import Table from '@/components/dsfr/Table';
import { DataDeploymentBatch, DataDeploymentZaeLayer } from '@/models/data-deployment';
import classes from './index.module.scss';
import { DeployStatusBadge, ItemDeployButton } from './shared';

export const Section: React.FC<{ title: string; empty: string; isEmpty: boolean; children: React.ReactNode }> = ({
    title,
    empty,
    isEmpty,
    children,
}) => (
    <section>
        {title ? <h3 className={`fr-h6 ${classes['section-title']}`}>{title}</h3> : null}
        {isEmpty ? <p className={`fr-text--sm ${classes.empty}`}>{empty}</p> : children}
    </section>
);

// `widths`: one entry per column, a class (id, actions) or undefined for an even share
export const NestedTable: React.FC<{
    caption: string;
    widths: (string | undefined)[];
    children: React.ReactNode;
}> = ({ caption, widths, children }) => (
    <Table caption={caption} size="sm" bordered className={classes.nested}>
        <colgroup>
            {widths.map((width, index) => (
                <col key={index} className={width} />
            ))}
        </colgroup>
        {children}
    </Table>
);

export const BatchesTable: React.FC<{
    batches: DataDeploymentBatch[];
    // null when there is no collectivity to deploy onto (then only the picker is offered)
    batchEndpoint: (batchId: number) => string | null;
    // offers deploying onto another collectivity picked in the modal
    pickGeozoneEndpoint?: (batchId: number) => string;
    geozoneName?: string | null;
}> = ({ batches, batchEndpoint, pickGeozoneEndpoint, geozoneName }) => (
    <Section title="Batches" empty="Aucun batch" isEmpty={!batches.length}>
        <NestedTable
            caption="Batches"
            widths={[
                classes['id-col'],
                classes['id-col'],
                undefined,
                undefined,
                classes['id-col'],
                undefined,
                undefined,
                classes['actions-col'],
            ]}
        >
            <thead>
                <tr>
                    <th scope="col">Id</th>
                    <th scope="col">Id run</th>
                    <th scope="col">Date création</th>
                    <th scope="col">Batch</th>
                    <th scope="col">Année</th>
                    <th scope="col">Fond de carte</th>
                    <th scope="col">Statut déploiement</th>
                    <th scope="col">
                        <span className="fr-sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                {/* keyed by id, not index: the deploy button holds per-row state (override
                    choice, "already launched") that a refetch reordering the rows would
                    otherwise transplant */}
                {batches.map((batch) => (
                    <tr key={batch.id}>
                        <td>{batch.id}</td>
                        <td>{batch.runId ?? '—'}</td>
                        <td>{batch.createdAt ? <DateCell date={batch.createdAt} /> : '—'}</td>
                        <td className={classes.url}>{batch.name ?? '—'}</td>
                        <td>{batch.year ?? '—'}</td>
                        <td>
                            {batch.tilesUrl ? (
                                <a
                                    className={`fr-link fr-link--sm ${classes.url}`}
                                    href={batch.tilesUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    {batch.tilesUrl}
                                </a>
                            ) : (
                                '—'
                            )}
                        </td>
                        <td>
                            <DeployStatusBadge status={batch.deployStatus} />
                        </td>
                        <td>
                            <div className={classes['row-actions']}>
                                <ItemDeployButton
                                    endpoint={batchEndpoint(batch.id)}
                                    pickGeozoneEndpoint={pickGeozoneEndpoint?.(batch.id)}
                                    geozoneName={geozoneName}
                                    kind="batch"
                                    name={batch.name}
                                    year={batch.year}
                                    deployable={batch.deployStatus === 'NOT_DEPLOYED'}
                                />
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </NestedTable>
    </Section>
);

export const ZaeLayersTable: React.FC<{
    zaeLayers: DataDeploymentZaeLayer[];
    // null when the department isn't in the app: nothing to deploy onto
    zaeEndpoint: (zaeId: number) => string | null;
    title?: string;
}> = ({ zaeLayers, zaeEndpoint, title = 'Zones à enjeux' }) => (
    <Section title={title} empty="Aucune zone à enjeux" isEmpty={!zaeLayers.length}>
        <NestedTable
            caption={title || 'Zones à enjeux'}
            widths={[classes['id-col'], undefined, undefined, undefined, undefined, undefined, classes['actions-col']]}
        >
            <thead>
                <tr>
                    <th scope="col">Id</th>
                    <th scope="col">Date création</th>
                    <th scope="col">Zone à enjeux</th>
                    <th scope="col">Type</th>
                    <th scope="col">Année</th>
                    <th scope="col">Statut déploiement</th>
                    <th scope="col">
                        <span className="fr-sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                {zaeLayers.map((zaeLayer) => (
                    <tr key={zaeLayer.id}>
                        <td>{zaeLayer.id}</td>
                        <td>{zaeLayer.createdAt ? <DateCell date={zaeLayer.createdAt} /> : '—'}</td>
                        <td>{zaeLayer.name ?? '—'}</td>
                        <td>{zaeLayer.typeName ?? zaeLayer.type ?? '—'}</td>
                        <td>{zaeLayer.year ?? '—'}</td>
                        <td>
                            <DeployStatusBadge status={zaeLayer.deployStatus} />
                        </td>
                        <td>
                            <div className={classes['row-actions']}>
                                <ItemDeployButton
                                    endpoint={zaeEndpoint(zaeLayer.id)}
                                    kind="zae"
                                    name={zaeLayer.name}
                                    // zae layers are always deployable — an already-deployed
                                    // one is redeployed by overriding the zone it produced.
                                    // (The API never reports DEPLOYMENT_RUNNING for them: the
                                    // import is queued, not tracked.)
                                    deployable
                                    alreadyDeployed={zaeLayer.deployStatus === 'DEPLOYED'}
                                />
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </NestedTable>
    </Section>
);
