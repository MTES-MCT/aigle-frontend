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
import { ObjectType, ObjectTypeDetail } from '@/models/object-type';
import { ObjectTypeCategory } from '@/models/object-type-category';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';
import isEqual from 'lodash/isEqual';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface DataFilter {
    q: string;
    objectTypeCategoriesUuids: string[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    objectTypeCategoriesUuids: [],
};

const Component: React.FC = () => {
    const { navigate, buildPath } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    const fetchObjectTypeCategories = () => api<ObjectType[]>(objectTypeCategoryEndpoints.list);

    const { data: objectTypeCategories } = useQuery({
        queryKey: [objectTypeCategoryEndpoints.list],
        queryFn: () => fetchObjectTypeCategories(),
    });

    return (
        <LayoutAdminBase
            title="Liste des types d'objets"
            actions={
                <Link className="fr-btn fr-btn--icon-left fr-icon-add-line" to={buildPath('/admin/object-types/form')}>
                    Ajouter un type d&apos;objet
                </Link>
            }
        >
            <DataTable<ObjectTypeDetail, DataFilter>
                endpoint={objectTypeEndpoints.list}
                showCopyUuidCol
                filter={filter}
                caption="Types d'objets"
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher un type d'objet"
                            type="search"
                            placeholder="Nom du type"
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
                            label="Thématiques"
                            placeholder="Déchets, constructions,..."
                            options={(objectTypeCategories || []).map(({ name, uuid }) => ({
                                value: uuid,
                                label: name,
                            }))}
                            value={filter.objectTypeCategoriesUuids}
                            onChange={(objectTypeCategoriesUuids: string[]) =>
                                setFilter((prev) => ({
                                    ...prev,
                                    objectTypeCategoriesUuids,
                                }))
                            }
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="createdAt">
                        Date création
                    </th>,
                    <th scope="col" key="color">
                        Couleur
                    </th>,
                    <th scope="col" key="name">
                        Nom
                    </th>,
                    <th scope="col" key="prescription">
                        Prescription
                    </th>,
                    <th scope="col" key="categories">
                        Thématiques
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: ObjectTypeDetail) => <DateCell date={item.createdAt} />,
                    (item: ObjectTypeDetail) => (
                        <span className={classes['color-cell']}>
                            <span
                                className={classes.swatch}
                                style={{ backgroundColor: item.color }}
                                aria-hidden="true"
                            />
                            <code>{item.color}</code>
                        </span>
                    ),
                    (item: ObjectTypeDetail) => item.name,
                    (item: ObjectTypeDetail) =>
                        item.prescriptionDurationYears ? (
                            `${item.prescriptionDurationYears} ans`
                        ) : (
                            <span className={classes.none}>Aucune</span>
                        ),
                    (item: ObjectTypeDetail) => (
                        <PillsDataCell<ObjectTypeCategory>
                            items={item.categories}
                            toLink={(cat) => `/admin/object-type-categories/form/${cat.uuid}`}
                            getLabel={(cat) => cat.name}
                        />
                    ),
                ]}
                onItemClick={({ uuid }) => navigate(`/admin/object-types/form/${uuid}`)}
            />
        </LayoutAdminBase>
    );
};

export default Component;
