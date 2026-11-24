import { geoEndpoints } from '@/api/endpoints';
import { CommuneTypeChange, CommuneTypeChangeRates } from '@/models/detection-type-overlap-report';
import api from '@/utils/api';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';

export interface TypeChangeRates {
    rates?: CommuneTypeChangeRates;
    ratesByUuid: Record<string, CommuneTypeChange>;
    loading: boolean;
    error: Error | null;
}

export const useTypeChangeRates = (filter: Record<string, string | string[]>, enabled: boolean): TypeChangeRates => {
    // computed on request by the API: not on every keystroke of the search
    const [debouncedFilter] = useDebouncedValue(filter, 400);
    const { data, isFetching, error } = useQuery({
        queryKey: [geoEndpoints.commune.typeChangeRates, debouncedFilter],
        queryFn: ({ signal }) =>
            api<CommuneTypeChangeRates>(geoEndpoints.commune.typeChangeRates, { params: debouncedFilter, signal }),
        enabled,
    });

    return {
        rates: data,
        ratesByUuid: Object.fromEntries((data?.communes ?? []).map((commune) => [commune.uuid, commune])),
        loading: isFetching || debouncedFilter !== filter,
        error,
    };
};
