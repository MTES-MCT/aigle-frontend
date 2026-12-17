import React from 'react';

import { userGroupEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import BulkImportExportButtons from '@/components/admin/BulkImportExport';
import DateCell from '@/components/admin/DateCell';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import PillsDataCell from '@/components/DataCells/PillsDataCell';
import DataTable from '@/components/DataTable';
import CheckboxGroup from '@/components/dsfr/CheckboxGroup';
import Input from '@/components/dsfr/Input';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { GeoCustomZone } from '@/models/geo/geo-custom-zone';
import { GeoZone } from '@/models/geo/geo-zone';
import { ObjectTypeCategory } from '@/models/object-type-category';
import { UserGroupDetail, UserGroupType, userGroupTypes } from '@/models/user-group';
import { userGroupBulkConfig } from '@/routes/admin/user-group/UserGroupList/bulkConfig';
import { USER_GROUP_TYPES_NAMES_MAP } from '@/utils/constants';
import isEqual from 'lodash/isEqual';
import { Link } from 'react-router-dom';

interface DataFilter {
    q: string;
    userGroupTypes: UserGroupType[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    userGroupTypes: [...userGroupTypes].sort(),
};

const Component: React.FC = () => {
    const { navigate, buildPath } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <LayoutAdminBase
            title="Liste des groupes d'utilisateurs"
            actions={
                <>
                    <BulkImportExportButtons config={userGroupBulkConfig} exportParams={filter} />
                    <Link
                        className="fr-btn fr-btn--icon-left fr-icon-add-line"
                        to={buildPath('/admin/user-groups/form')}
                    >
                        Ajouter un groupe
                    </Link>
                </>
            }
        >
            <DataTable<UserGroupDetail, DataFilter>
                endpoint={userGroupEndpoints.list}
                showCopyUuidCol
                filter={filter}
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher un groupe"
                            type="search"
                            placeholder="Nom du groupe"
                            value={filter.q}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    q: value,
                                }));
                            }}
                        />

                        <CheckboxGroup<UserGroupType>
                            legend="Type"
                            size="sm"
                            value={filter.userGroupTypes}
                            options={userGroupTypes.map((type) => ({
                                value: type,
                                label: USER_GROUP_TYPES_NAMES_MAP[type],
                            }))}
                            onChange={(userGroupTypes) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    userGroupTypes: [...userGroupTypes].sort(),
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="createdAt">
                        Date création
                    </th>,
                    <th scope="col" key="name">
                        Nom
                    </th>,
                    <th scope="col" key="userGroupType">
                        Type
                    </th>,
                    <th scope="col" key="categories">
                        Thématiques
                    </th>,
                    <th scope="col" key="collectivities">
                        Collectivités
                    </th>,
                    <th scope="col" key="geoCustomZones">
                        Zones
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: UserGroupDetail) => <DateCell date={item.createdAt} />,
                    (item: UserGroupDetail) => item.name,
                    (item: UserGroupDetail) => USER_GROUP_TYPES_NAMES_MAP[item.userGroupType],
                    (item: UserGroupDetail) => (
                        <PillsDataCell<ObjectTypeCategory>
                            items={item.objectTypeCategories}
                            toLink={(cat) => `/admin/object-type-categories/form/${cat.uuid}`}
                            getLabel={(cat) => cat.name}
                        />
                    ),
                    (item: UserGroupDetail) => (
                        <PillsDataCell<GeoZone>
                            items={[...item.regions, ...item.departments, ...item.epcis, ...item.communes]}
                            getLabel={(geo) => geo.name}
                        />
                    ),
                    (item: UserGroupDetail) => (
                        <PillsDataCell<GeoCustomZone> items={item.geoCustomZones} getLabel={(geo) => geo.name} />
                    ),
                ]}
                caption="Groupes d'utilisateurs"
                onItemClick={({ uuid }) => navigate(`/admin/user-groups/form/${uuid}`)}
            />
        </LayoutAdminBase>
    );
};

export default Component;
