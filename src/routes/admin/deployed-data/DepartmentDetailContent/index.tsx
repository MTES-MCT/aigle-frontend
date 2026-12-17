import React, { useState } from 'react';

import Accordion from '@/components/dsfr/Accordion';
import Table from '@/components/dsfr/Table';
import { DeployedDataDepartment, getDeployedDepartmentUsersCount } from '@/models/deployed-data';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

const NEW_TAB_PROPS = { target: '_blank', rel: 'noopener noreferrer' } as const;

interface StatProps {
    icon: string;
    label: string;
    value: number;
}

const Stat: React.FC<StatProps> = ({ icon, label, value }) => (
    <li className={classes.stat}>
        <span className={clsx(icon, classes['stat-icon'])} aria-hidden="true" />
        <span className={classes['stat-value']}>{value}</span>
        <span className={classes['stat-label']}>{label}</span>
    </li>
);

interface SectionProps {
    icon: string;
    title: string;
    count: number;
    children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ icon, title, count, children }) => (
    <section className={classes.section}>
        <h2 className={clsx('fr-h6', classes['section-title'])}>
            <span className={clsx(icon, 'fr-icon--sm')} aria-hidden="true" />
            {title}
            <span className="fr-badge fr-badge--sm fr-badge--no-icon">{count}</span>
        </h2>
        {children}
    </section>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className={clsx('fr-text--sm', classes.muted)}>{children}</p>
);

const CountsTable: React.FC<{
    caption: string;
    nameHeader: string;
    totalHeader: string;
    zaeHeader: string;
    rows: { key: string; name: React.ReactNode; total: number; zae: number }[];
}> = ({ caption, nameHeader, totalHeader, zaeHeader, rows }) => (
    <Table caption={caption} size="sm" bordered className={classes.table}>
        <thead>
            <tr>
                <th scope="col">{nameHeader}</th>
                <th scope="col" className={classes['count-col']}>
                    {totalHeader}
                </th>
                <th scope="col" className={classes['count-col']}>
                    {zaeHeader}
                </th>
            </tr>
        </thead>
        <tbody>
            {rows.map((row) => (
                <tr key={row.key}>
                    <td>{row.name}</td>
                    <td className={classes['count-col']}>{row.total}</td>
                    <td className={classes['count-col']}>{row.zae}</td>
                </tr>
            ))}
        </tbody>
    </Table>
);

const GroupUsers: React.FC<{ group: DeployedDataDepartment['userGroups'][number] }> = ({ group }) => {
    const [expanded, setExpanded] = useState(false);

    return (
        <Accordion
            titleAs="h4"
            expanded={expanded}
            onToggle={setExpanded}
            title={`${group.users.length} utilisateur${group.users.length > 1 ? 's' : ''}`}
        >
            <ul className={classes.users}>
                {group.users.map((user) => (
                    <li key={user.uuid}>
                        <Link
                            className="fr-link fr-link--sm fr-icon-user-line fr-link--icon-left"
                            to={`/admin/users/form/${user.uuid}`}
                            {...NEW_TAB_PROPS}
                        >
                            {user.email}
                        </Link>
                    </li>
                ))}
            </ul>
        </Accordion>
    );
};

interface ComponentProps {
    department: DeployedDataDepartment;
}

const Component: React.FC<ComponentProps> = ({ department }) => {
    const usersCount = getDeployedDepartmentUsersCount(department);

    return (
        <div className={classes.container}>
            <ul className={classes.stats}>
                <Stat icon="fr-icon-ruler-line" label="Parcelles" value={department.parcelsCount} />
                <Stat
                    icon="fr-icon-community-line"
                    label="Communes déployées"
                    value={department.communesWithDetectionsCount}
                />
                <Stat
                    icon="fr-icon-file-text-line"
                    label="Parcelles mises à jour via SITADEL"
                    value={department.sitadelUpdatedParcelsCount}
                />
                <Stat icon="fr-icon-team-line" label="Groupes" value={department.userGroups.length} />
                <Stat icon="fr-icon-user-line" label="Utilisateurs" value={usersCount} />
                <Stat
                    icon="fr-icon-road-map-line"
                    label="Fonds de carte"
                    value={department.detectionsByTileSet.length}
                />
            </ul>

            <Section icon="fr-icon-community-line" title="Communes avec détections" count={department.communes.length}>
                {department.communes.length ? (
                    <CountsTable
                        caption="Communes avec détections"
                        nameHeader="Commune"
                        totalHeader="Nombre total d’objets"
                        zaeHeader="Nombre d’objets inclus en ZAE"
                        rows={department.communes.map((commune) => ({
                            key: commune.uuid,
                            name: commune.name,
                            total: commune.detectionObjectsCount,
                            zae: commune.detectionObjectsInCustomZoneCount,
                        }))}
                    />
                ) : (
                    <Empty>Aucune commune</Empty>
                )}
            </Section>

            <Section
                icon="fr-icon-bar-chart-box-line"
                title="Détections par fond de carte"
                count={department.detectionsByTileSet.length}
            >
                {department.detectionsByTileSet.length ? (
                    <CountsTable
                        caption="Détections par fond de carte"
                        nameHeader="Fond de carte"
                        totalHeader="Nombre total de détections"
                        zaeHeader="Nombre de détections incluses en ZAE"
                        rows={department.detectionsByTileSet.map((tileSet) => ({
                            key: tileSet.uuid,
                            name: (
                                <Link
                                    className="fr-link fr-link--sm"
                                    to={`/admin/tile-sets/form/${tileSet.uuid}`}
                                    {...NEW_TAB_PROPS}
                                >
                                    {tileSet.name}
                                </Link>
                            ),
                            total: tileSet.detectionsCount,
                            zae: tileSet.detectionsInCustomZoneCount,
                        }))}
                    />
                ) : (
                    <Empty>Aucune détection</Empty>
                )}
            </Section>

            <Section icon="fr-icon-team-line" title="Groupes utilisateurs" count={department.userGroups.length}>
                {department.userGroups.length ? (
                    <ul className={classes.groups}>
                        {department.userGroups.map((group) => (
                            <li key={group.uuid} className={classes.group}>
                                <h3 className="fr-text--md fr-text--bold fr-mb-1w">
                                    <Link
                                        className="fr-link"
                                        to={`/admin/user-groups/form/${group.uuid}`}
                                        {...NEW_TAB_PROPS}
                                    >
                                        {group.name}
                                    </Link>
                                </h3>
                                {group.users.length ? <GroupUsers group={group} /> : <Empty>Aucun utilisateur</Empty>}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty>Aucun groupe utilisateur</Empty>
                )}
            </Section>

            <Section icon="fr-icon-shapes-line" title="Zones à enjeux" count={department.customZones.length}>
                {department.customZones.length ? (
                    <ul className={classes.zones}>
                        {department.customZones.map((zone) => (
                            <li key={zone.uuid}>
                                <span
                                    className={classes.swatch}
                                    style={zone.color ? { backgroundColor: zone.color } : undefined}
                                    aria-hidden="true"
                                />
                                <Link
                                    className="fr-link fr-link--sm"
                                    to={`/admin/custom-zones/form/${zone.uuid}`}
                                    {...NEW_TAB_PROPS}
                                >
                                    {zone.categoryName ?? zone.name}
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty>Aucune zone à enjeux</Empty>
                )}
            </Section>
        </div>
    );
};

export default Component;
