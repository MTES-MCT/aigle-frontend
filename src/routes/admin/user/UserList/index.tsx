import React, { useState } from 'react';

import { userGroupEndpoints, usersEndpoints } from '@/api/endpoints';
import PillsDataCell from '@/components/DataCells/PillsDataCell';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import BulkImportExportButtons from '@/components/admin/BulkImportExport';
import DateCell from '@/components/admin/DateCell';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import CheckboxGroup from '@/components/dsfr/CheckboxGroup';
import Input from '@/components/dsfr/Input';
import MultiSelect from '@/components/dsfr/MultiSelect';
import Tooltip from '@/components/dsfr/Tooltip';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { Uuided } from '@/models/data';
import { User, UserGroupRight, UserRole, UserUserGroup, userRoles } from '@/models/user';
import { UserGroup } from '@/models/user-group';
import ProConnectSettingsModal from '@/routes/admin/user/UserList/ProConnectSettingsModal';
import { userBulkConfig } from '@/routes/admin/user/UserList/bulkConfig';
import { useAuth } from '@/store/slices/auth';
import api from '@/utils/api';
import { DEFAULT_DATETIME_FORMAT, ROLES_NAMES_MAP, USER_GROUP_RIGHTS_ORDERED } from '@/utils/constants';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import isEqual from 'lodash/isEqual';
import { Link } from 'react-router-dom';

interface DataFilter {
    email: string;
    roles: UserRole[];
    user_group_uuids: string[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    email: '',
    roles: [...userRoles].sort(),
    user_group_uuids: [],
};

const RIGHT_ICONS: Record<UserGroupRight, string> = {
    WRITE: 'fr-icon-edit-line',
    ANNOTATE: 'fr-icon-chat-3-line',
    READ: 'fr-icon-eye-line',
};

interface UuidedUserUserGroup extends Uuided {
    userUserGroup: UserUserGroup;
}

const Component: React.FC = () => {
    const { userMe } = useAuth();
    const { navigate, buildPath } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);
    const [proConnectOpened, setProConnectOpened] = useState(false);

    const { data: userGroups } = useQuery({
        queryKey: [userGroupEndpoints.list],
        queryFn: () => api<UserGroup[]>(userGroupEndpoints.list),
    });

    return (
        <LayoutAdminBase
            title="Liste des utilisateurs"
            actions={
                <>
                    {userMe?.userRole === 'SUPER_ADMIN' ? (
                        <button
                            type="button"
                            className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-lock-line"
                            onClick={() => setProConnectOpened(true)}
                        >
                            Connexion ProConnect
                        </button>
                    ) : null}
                    <BulkImportExportButtons config={userBulkConfig} exportParams={filter} />
                    <Link
                        className="fr-btn fr-btn--icon-left fr-icon-user-add-line"
                        to={buildPath('/admin/users/form')}
                    >
                        Ajouter un utilisateur
                    </Link>
                </>
            }
        >
            <DataTable<User, DataFilter>
                endpoint={usersEndpoints.list}
                showCopyUuidCol
                filter={filter}
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher un utilisateur"
                            type="search"
                            placeholder="Adresse électronique"
                            value={filter.email}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    email: value,
                                }));
                            }}
                        />

                        <CheckboxGroup<UserRole>
                            legend="Rôles"
                            size="sm"
                            value={filter.roles}
                            options={userRoles.map((role) => ({ value: role, label: ROLES_NAMES_MAP[role] }))}
                            onChange={(roles) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    roles: [...roles].sort(),
                                }));
                            }}
                        />

                        <MultiSelect
                            label="Groupes"
                            placeholder="Filtrer par groupe"
                            options={(userGroups ?? []).map((ug) => ({
                                value: ug.uuid,
                                label: ug.name,
                            }))}
                            value={filter.user_group_uuids}
                            onChange={(user_group_uuids) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    user_group_uuids,
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="createdAt">
                        Date création
                    </th>,
                    <th scope="col" key="email">
                        Adresse électronique
                    </th>,
                    <th scope="col" key="role">
                        Rôle
                    </th>,
                    <th scope="col" key="isStaff">
                        Interne
                    </th>,
                    <th scope="col" key="groups">
                        Groupes
                    </th>,
                    <th scope="col" key="pathValidation">
                        Parcours
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: User) => <DateCell date={item.createdAt} />,
                    (item: User) => item.email,
                    (item: User) => ROLES_NAMES_MAP[item.userRole],
                    (item: User) =>
                        item.isStaff ? (
                            <span className="fr-icon-check-line fr-icon--sm" role="img" aria-label="Oui" />
                        ) : null,
                    (item: User) => (
                        <PillsDataCell<UuidedUserUserGroup>
                            items={item.userUserGroups.map((userUserGroup) => ({
                                uuid: userUserGroup.userGroup.uuid,
                                userUserGroup,
                            }))}
                            getLabel={(item) => item.userUserGroup.userGroup.name}
                            toLink={
                                userMe?.userRole !== 'SUPER_ADMIN'
                                    ? undefined
                                    : (item) => `/admin/user-groups/form/${item.uuid}`
                            }
                            getIcon={(item) => {
                                const right = USER_GROUP_RIGHTS_ORDERED.find((right) =>
                                    item.userUserGroup.userGroupRights.includes(right),
                                );
                                return right ? RIGHT_ICONS[right] : undefined;
                            }}
                        />
                    ),
                    (item: User) => {
                        const progress = item.pathValidation;
                        // Never started: blank, like the Interne column.
                        if (!progress) {
                            return null;
                        }

                        const done = progress.completedAt !== null;
                        const date = progress.completedAt ?? progress.updatedAt;

                        const badge = (
                            <p
                                className={
                                    done
                                        ? 'fr-badge fr-badge--sm fr-badge--success'
                                        : 'fr-badge fr-badge--sm fr-badge--no-icon'
                                }
                                tabIndex={date ? 0 : undefined}
                            >
                                {progress.checkedCount} / {progress.itemCount}
                            </p>
                        );

                        return date ? (
                            <Tooltip
                                label={`${done ? 'Parcours validé' : 'Dernière modification'} le ${format(date, DEFAULT_DATETIME_FORMAT)}`}
                            >
                                {badge}
                            </Tooltip>
                        ) : (
                            badge
                        );
                    },
                ]}
                caption="Utilisateurs"
                onItemClick={({ uuid }) => navigate(`/admin/users/form/${uuid}`)}
            />
            {userMe?.userRole === 'SUPER_ADMIN' ? (
                <ProConnectSettingsModal opened={proConnectOpened} onClose={() => setProConnectOpened(false)} />
            ) : null}
        </LayoutAdminBase>
    );
};

export default Component;
