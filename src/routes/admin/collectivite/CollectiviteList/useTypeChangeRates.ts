import { geoEndpoints } from '@/api/endpoints';
import {
    CollectivityTypeChange,
    CollectivityTypeChangeRates,
    CommuneTypeChange,
    CommuneTypeChangeRates,
} from '@/models/detection-type-overlap-report';
import api from '@/utils/api';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';

export type TypeChangeCollectivityType = 'commune' | 'epci' | 'department';

export const TYPE_CHANGE_COLLECTIVITY_TYPES: TypeChangeCollectivityType[] = ['commune', 'epci', 'department'];

export interface TypeChangeRates {
    collectivityType: TypeChangeCollectivityType;
    // communes: computed on request, null above the API's maximum
    communeRates?: CommuneTypeChangeRates;
    // EPCIs and departments: what the « Superpositions » report stored for their communes
    collectivities?: CollectivityTypeChange[];
    ratesByUuid: Record<string, CommuneTypeChange | CollectivityTypeChange>;
    loading: boolean;
    error: Error | null;
}

export const useTypeChangeRates = (
    collectivityType: TypeChangeCollectivityType,
    filter: Record<string, string | string[]>,
    enabled: boolean,
): TypeChangeRates => {
    // computed on request for the communes: not on every keystroke of the search
    const [debouncedFilter] = useDebouncedValue(filter, 400);
    const endpoint = geoEndpoints[collectivityType].typeChangeRates;
    const { data, isFetching, error } = useQuery({
        queryKey: [endpoint, debouncedFilter],
        queryFn: ({ signal }) =>
            api<CommuneTypeChangeRates | CollectivityTypeChangeRates>(endpoint, { params: debouncedFilter, signal }),
        enabled,
    });

    const communeRates = data && 'communesCount' in data ? data : undefined;
    const collectivities = data && 'collectivities' in data ? data.collectivities : undefined;
    const rows: (CommuneTypeChange | CollectivityTypeChange)[] = communeRates?.communes ?? collectivities ?? [];

    return {
        collectivityType,
        communeRates,
        collectivities,
        ratesByUuid: Object.fromEntries(rows.map((row) => [row.uuid, row])),
        loading: isFetching || debouncedFilter !== filter,
        error,
    };
};
