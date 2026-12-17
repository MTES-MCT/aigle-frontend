import React from 'react';

import { objectTypeCategoryEndpoints, objectTypeEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import PillsDataCell from '@/components/DataCells/PillsDataCell';
import DataTable from '@/components/DataTable';
import Input from '@/components/dsfr/Input';
import MultiSelect from '@/components/dsfr/MultiSelect';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { Uuided } from '@/models/data';
import { ObjectType } from '@/models/object-type';
import {
    ObjectTypeCategoryDetail,
    ObjectTypeCategoryObjectType,
    ObjectTypeCategoryObjectTypeStatus,
} from '@/models/object-type-category';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';
import isEqual from 'lodash/isEqual';
import { Link } from 'react-router-dom';

interface DataFilter {
    q: string;
    objectTypesUuids: string[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    objectTypesUuids: [],
};

interface ObjectTypeCategoryObjectTypePill extends Uuided {
    objectTypeCategoryObjectType: ObjectTypeCategoryObjectType;
}

// the tag's icon says how the type shows in the category
const STATUS_ICONS: Record<ObjectTypeCategoryObjectTypeStatus, string> = {
    VISIBLE: 'fr-icon-eye-line',
    OTHER_CATEGORY: 'fr-icon-folder-2-line',
    HIDDEN: 'fr-icon-eye-off-line',
};

const Component: React.FC = () => {
    const { navigate, buildPath } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    const fetchObjectTypes = () => api<ObjectType[]>(objectTypeEndpoints.list);

    const { data: objectTypes } = useQuery({
        queryKey: [objectTypeEndpoints.list],
        queryFn: () => fetchObjectTypes(),
    });
    return (
        <LayoutAdminBase
            title="Liste des thématiques"
            actions={
                <Link
                    className="fr-btn fr-btn--icon-left fr-icon-add-line"
                    to={buildPath('/admin/object-type-categories/form')}
                >
                    Ajouter une thématique
                </Link>
            }
        >
            <DataTable<ObjectTypeCategoryDetail, DataFilter>
                endpoint={objectTypeCategoryEndpoints.list}
                showCopyUuidCol
                filter={filter}
                caption="Thématiques"
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher une thématique"
                            type="search"
                            placeholder="Nom de la thématique"
                            value={filter.q}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    q: value,
                                }));
                            }}
                        />
                        <MultiSelect
                            label="Types d'objets"
                            placeholder="Caravane, piscine,..."
                            options={(objectTypes || []).map(({ name, uuid }) => ({
                                value: uuid,
                                label: name,
                            }))}
                            value={filter.objectTypesUuids}
                            onChange={(objectTypesUuids: string[]) =>
                                setFilter((prev) => ({
                                    ...prev,
                                    objectTypesUuids,
                                }))
                            }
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
                    <th scope="col" key="objectTypes">
                        Types d&apos;objets
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: ObjectTypeCategoryDetail) => <DateCell date={item.createdAt} />,
                    (item: ObjectTypeCategoryDetail) => item.name,
                    (item: ObjectTypeCategoryDetail) => (
                        <PillsDataCell<ObjectTypeCategoryObjectTypePill>
                            items={item.objectTypeCategoryObjectTypes.map((objectTypeCategoryObjectType) => ({
                                uuid: objectTypeCategoryObjectType.objectType.uuid,
                                objectTypeCategoryObjectType,
                            }))}
                            getLabel={(item) => item.objectTypeCategoryObjectType.objectType.name}
                            toLink={(item) =>
                                `/admin/object-types/form/${item.objectTypeCategoryObjectType.objectType.uuid}`
                            }
                            getIcon={(item) =>
                                STATUS_ICONS[item.objectTypeCategoryObjectType.objectTypeCategoryObjectTypeStatus]
                            }
                        />
                    ),
                ]}
                onItemClick={({ uuid }) => navigate(`/admin/object-type-categories/form/${uuid}`)}
            />
        </LayoutAdminBase>
    );
};

export default Component;
