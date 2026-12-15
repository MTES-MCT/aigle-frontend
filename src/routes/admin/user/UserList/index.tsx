import React, { useState } from 'react';

import { userGroupEndpoints, usersEndpoints } from '@/api/endpoints';
import PillsDataCell from '@/components/DataCells/PillsDataCell';
import DataTable from '@/components/DataTable';
import SoloAccordion from '@/components/SoloAccordion';
import BulkImportExportButtons from '@/components/admin/BulkImportExport';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import UserGroupRightIcon from '@/components/icons/UserGroupRightIcon';
import DateInfo from '@/components/ui/DateInfo';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { Uuided } from '@/models/data';
import { User, UserRole, UserUserGroup, userRoles } from '@/models/user';
import { UserGroup } from '@/models/user-group';
import ProConnectSettingsModal from '@/routes/admin/user/UserList/ProConnectSettingsModal';
import { userBulkConfig } from '@/routes/admin/user/UserList/bulkConfig';
import { useAuth } from '@/store/slices/auth';
import api from '@/utils/api';
import { DEFAULT_DATETIME_FORMAT, ROLES_NAMES_MAP, USER_GROUP_RIGHTS_ORDERED } from '@/utils/constants';
import { Badge, Button, Checkbox, Input, MultiSelect, Stack, Table, Tooltip } from '@mantine/core';
import { IconCheck, IconKey, IconSearch, IconUserPlus } from '@tabler/icons-react';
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
                        <Button
                            variant="light"
                            mr="md"
                            leftSection={<IconKey size={16} />}
                            onClick={() => setProConnectOpened(true)}
                        >
                            Connexion ProConnect
                        </Button>
                    ) : null}
                    <BulkImportExportButtons config={userBulkConfig} exportParams={filter} />
                    <Button leftSection={<IconUserPlus />} component={Link} to={buildPath('/admin/users/form')}>
                        Ajouter un utilisateur
                    </Button>
                </>
            }
        >
            <DataTable<User, DataFilter>
                endpoint={usersEndpoints.list}
                showCopyUuidCol
                filter={filter}
                SoloAccordion={
                    <SoloAccordion indicatorShown={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            placeholder="Rechercher un utilisateur"
                            leftSection={<IconSearch size={16} />}
                            value={filter.email}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    email: value,
                                }));
                            }}
                        />

                        <Checkbox.Group
                            label="Rôles"
                            value={filter.roles}
                            onChange={(roles) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    roles: (roles as UserRole[]).sort(),
                                }));
                            }}
                        >
                            <Stack gap={0}>
                                {userRoles.map((role) => (
                                    <Checkbox mt="xs" key={role} value={role} label={ROLES_NAMES_MAP[role]} />
                                ))}
                            </Stack>
                        </Checkbox.Group>

                        <MultiSelect
                            label="Groupes"
                            placeholder="Filtrer par groupe"
                            data={(userGroups ?? []).map((ug) => ({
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
                            searchable
                            clearable
                            hidePickedOptions
                        />
                    </SoloAccordion>
                }
                tableHeader={[
                    <Table.Th key="createdAt">Date création</Table.Th>,
                    <Table.Th key="email">Email</Table.Th>,
                    <Table.Th key="role">Rôle</Table.Th>,
                    <Table.Th key="isStaff">Interne</Table.Th>,
                    <Table.Th key="groups">Groupes</Table.Th>,
                    <Table.Th key="pathValidation">Parcours</Table.Th>,
                ]}
                tableBodyRenderFns={[
                    (item: User) => <DateInfo date={item.createdAt} />,
                    (item: User) => item.email,
                    (item: User) => ROLES_NAMES_MAP[item.userRole],
                    (item: User) => (item.isStaff ? <IconCheck size={16} /> : null),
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
                            getLeftSection={(item) => {
                                for (const right of USER_GROUP_RIGHTS_ORDERED) {
                                    if (item.userUserGroup.userGroupRights.includes(right)) {
                                        return <UserGroupRightIcon size={14} userGroupRight={right} />;
                                    }
                                }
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

                        return (
                            <Tooltip
                                label={
                                    date
                                        ? `${done ? 'Parcours validé' : 'Dernière modification'} le ${format(date, DEFAULT_DATETIME_FORMAT)}`
                                        : undefined
                                }
                                disabled={!date}
                            >
                                <Badge
                                    variant="light"
                                    color={done ? 'green' : 'gray'}
                                    leftSection={done ? <IconCheck size={12} /> : undefined}
                                >
                                    {progress.checkedCount} / {progress.itemCount}
                                </Badge>
                            </Tooltip>
                        );
                    },
                ]}
                onItemClick={({ uuid }) => navigate(`/admin/users/form/${uuid}`)}
            />
            {userMe?.userRole === 'SUPER_ADMIN' ? (
                <ProConnectSettingsModal opened={proConnectOpened} onClose={() => setProConnectOpened(false)} />
            ) : null}
        </LayoutAdminBase>
    );
};

export default Component;
