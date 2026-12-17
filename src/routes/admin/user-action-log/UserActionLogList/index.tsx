import React from 'react';

import { userActionLogEndpoints } from '@/api/endpoints';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import CheckboxGroup from '@/components/dsfr/CheckboxGroup';
import Input from '@/components/dsfr/Input';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { UserActionLog, UserActionLogAction, userActionLogActions } from '@/models/user-action-log';
import isEqual from 'lodash/isEqual';
import classes from './index.module.scss';

interface DataFilter {
    route: string;
    actions: UserActionLogAction[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    route: '',
    actions: [...userActionLogActions].sort(),
};

const ACTION_LABELS: Record<UserActionLogAction, string> = {
    CREATE: 'Création',
    UPDATE: 'Mise à jour',
    PARTIAL_UPDATE: 'Mise à jour partielle',
    DESTROY: 'Suppression',
    CUSTOM: 'Personnalisée',
};

// DSFR system badges: the icon says the kind as much as the colour
const ACTION_BADGE_CLASSES: Record<UserActionLogAction, string> = {
    CREATE: 'fr-badge--success',
    UPDATE: 'fr-badge--info',
    PARTIAL_UPDATE: 'fr-badge--info fr-badge--no-icon',
    DESTROY: 'fr-badge--error',
    CUSTOM: 'fr-badge--no-icon',
};

const formatData = (data: unknown): string => {
    if (data === null || data === undefined) {
        return '—';
    }
    try {
        return JSON.stringify(data, null, 2);
    } catch {
        return String(data);
    }
};

const Component: React.FC = () => {
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <LayoutAdminBase title="Journal des actions">
            <DataTable<UserActionLog, DataFilter>
                endpoint={userActionLogEndpoints.list}
                showCopyUuidCol
                filter={filter}
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher une route"
                            type="search"
                            placeholder="/api/user-group/"
                            value={filter.route}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    route: value,
                                }));
                            }}
                        />

                        <CheckboxGroup<UserActionLogAction>
                            legend="Actions"
                            size="sm"
                            value={filter.actions}
                            options={userActionLogActions.map((action) => ({
                                value: action,
                                label: ACTION_LABELS[action],
                            }))}
                            onChange={(actions) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    actions: [...actions].sort(),
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="createdAt">
                        Date
                    </th>,
                    <th scope="col" key="user">
                        Utilisateur
                    </th>,
                    <th scope="col" key="action">
                        Action
                    </th>,
                    <th scope="col" key="route">
                        Route
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: UserActionLog) => <DateCell date={item.createdAt} />,
                    (item: UserActionLog) => item.user?.email ?? '—',
                    (item: UserActionLog) => (
                        <p className={`fr-badge fr-badge--sm ${ACTION_BADGE_CLASSES[item.action]}`}>
                            {ACTION_LABELS[item.action]}
                        </p>
                    ),
                    (item: UserActionLog) => <code className={classes.route}>{item.route}</code>,
                ]}
                caption="Journal des actions"
                getExpandedContent={(item: UserActionLog) => (
                    <pre className={classes.data}>
                        <code>{formatData(item.data)}</code>
                    </pre>
                )}
            />
        </LayoutAdminBase>
    );
};

export default Component;
