import { customZoneEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import DataTable from '@/components/DataTable';
import Input from '@/components/dsfr/Input';
import OptionalText from '@/components/ui/OptionalText';
import { GeoCustomZoneCategory } from '@/models/geo/geo-custom-zone-category';
import ColorValue from '@/routes/admin/custom-zone/ColorValue';
import { useAuth } from '@/store/slices/auth';
import { isEqual } from 'lodash';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface DataFilter {
    q: string;
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
};

const Component: React.FC = () => {
    const navigate = useNavigate();
    const { userMe } = useAuth();
    const [filter, setFilter] = useState<DataFilter>(DATA_FILTER_INITIAL_VALUE);

    return (
        <DataTable<GeoCustomZoneCategory, DataFilter>
            endpoint={customZoneEndpoints.category.list}
            caption="Catégories de zones à enjeux"
            showCopyUuidCol
            filter={filter}
            filters={
                <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                    <Input
                        label="Rechercher une catégorie"
                        type="search"
                        placeholder="Nom de la catégorie"
                        value={filter.q}
                        onChange={(event) => {
                            const value = event.currentTarget.value;
                            setFilter((filter) => ({
                                ...filter,
                                q: value,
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
                <th scope="col" key="nameShort">
                    Nom court
                </th>,
                <th scope="col" key="description">
                    Description
                </th>,
                <th scope="col" key="color">
                    Couleur
                </th>,
            ]}
            tableBodyRenderFns={[
                (item: GeoCustomZoneCategory) => <DateCell date={item.createdAt} />,
                (item: GeoCustomZoneCategory) => item.name,
                (item: GeoCustomZoneCategory) => item.nameShort,
                (item: GeoCustomZoneCategory) => (
                    <OptionalText text={item.description} emptyText="aucune description" />
                ),
                (item: GeoCustomZoneCategory) => <ColorValue color={item.color} />,
            ]}
            onItemClick={
                userMe?.userRole === 'SUPER_ADMIN'
                    ? ({ uuid }) => navigate(`/admin/custom-zones/category-form/${uuid}`)
                    : undefined
            }
        />
    );
};

export default Component;
