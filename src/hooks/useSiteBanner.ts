import { siteBannerEndpoints } from '@/api/endpoints';
import { SiteBanner } from '@/models/site-banner';
import { useAuth } from '@/store/slices/auth';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';

// The banner set in the admin: shown in the header, edited in /admin/site-banner (same cache entry).
export const useSiteBanner = () => {
    const { userMe } = useAuth();

    return useQuery({
        queryKey: [siteBannerEndpoints.detail],
        // 204 when there is nothing to show
        queryFn: async ({ signal }) =>
            (await api<SiteBanner | undefined>(siteBannerEndpoints.detail, { signal })) ?? null,
        enabled: !!userMe,
        staleTime: 5 * 60 * 1000,
    });
};
