import { customZoneEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import DataTable from '@/components/DataTable';
import Input from '@/components/dsfr/Input';
import OptionalText from '@/components/ui/OptionalText';
import { GeoCustomZone } from '@/models/geo/geo-custom-zone';
import ColorValue from '@/routes/admin/custom-zone/ColorValue';
import { useAuth } from '@/store/slices/auth';
import { GEO_CUSTOM_ZONE_STATUSES_NAMES_MAP } from '@/utils/constants';
import { isEqual } from 'lodash';
import React from 'react';
import { useNavigate } from 'react-router-dom';

import { CUSTOM_ZONE_DATA_FILTER_INITIAL_VALUE, CustomZoneDataFilter } from '../types';

interface Props {
    filter: CustomZoneDataFilter;
    onFilterChange: React.Dispatch<React.SetStateAction<CustomZoneDataFilter>>;
}

const Component: React.FC<Props> = ({ filter, onFilterChange }) => {
    const navigate = useNavigate();
    const { userMe } = useAuth();

    return (
        <DataTable<GeoCustomZone, CustomZoneDataFilter>
            endpoint={customZoneEndpoints.list}
            caption="Zones à enjeux"
            showCopyUuidCol
            filter={filter}
            filters={
                <AdminFilters active={!isEqual(filter, CUSTOM_ZONE_DATA_FILTER_INITIAL_VALUE)}>
                    <Input
                        label="Rechercher une zone"
                        type="search"
                        placeholder="Nom de la zone"
                        value={filter.q}
                        onChange={(event) => {
                            const value = event.currentTarget.value;
                            onFilterChange((prev) => ({
                                ...prev,
                                q: value,
                            }));
                        }}
                    />
                </AdminFilters>
            }
            tableHeader={[
                <th scope="col" key="id">
                    ID
                </th>,
                <th scope="col" key="createdAt">
                    Date création
                </th>,
                <th scope="col" key="name">
                    Nom
                </th>,
                <th scope="col" key="nameShort">
                    Nom court
                </th>,
                <th scope="col" key="geoCustomZoneCategoryName">
                    Catégorie
                </th>,
                <th scope="col" key="color">
                    Couleur
                </th>,
                <th scope="col" key="description">
                    Description
                </th>,
                ...(userMe?.userRole === 'SUPER_ADMIN'
                    ? [
                          <th scope="col" key="status">
                              Statut
                          </th>,
                      ]
                    : []),
            ]}
            tableBodyRenderFns={[
                (item: GeoCustomZone) => item.id,
                (item: GeoCustomZone) => <DateCell date={item.createdAt} />,
                (item: GeoCustomZone) => item.name,
                (item: GeoCustomZone) => <OptionalText text={item.nameShort} />,
                (item: GeoCustomZone) => (
                    <OptionalText text={item.geoCustomZoneCategory?.name} emptyText="aucune catégorie" />
                ),
                (item: GeoCustomZone) => (
                    <ColorValue color={item.geoCustomZoneCategory ? item.geoCustomZoneCategory.color : item.color} />
                ),
                (item: GeoCustomZone) => <OptionalText text={item.description} emptyText="aucune description" />,
                ...(userMe?.userRole === 'SUPER_ADMIN'
                    ? [(item: GeoCustomZone) => GEO_CUSTOM_ZONE_STATUSES_NAMES_MAP[item.geoCustomZoneStatus]]
                    : []),
            ]}
            onItemClick={({ uuid }) => navigate(`/admin/custom-zones/form/${uuid}`)}
        />
    );
};

export default Component;
