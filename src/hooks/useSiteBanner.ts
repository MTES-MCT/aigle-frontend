import { siteBannerEndpoints } from '@/api/endpoints';
import { SiteBanner, SiteBannerContent } from '@/models/site-banner';
import { useAuth } from '@/store/slices/auth';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';

const STALE_TIME = 5 * 60 * 1000;

// The banner set in the admin: shown in the header, edited in /admin/site-banner (same cache entry).
export const useSiteBanner = () => {
    const { userMe } = useAuth();

    return useQuery({
        queryKey: [siteBannerEndpoints.detail],
        // 204 when there is nothing to show
        queryFn: async ({ signal }) =>
            (await api<SiteBanner | undefined>(siteBannerEndpoints.detail, { signal })) ?? null,
        enabled: !!userMe,
        staleTime: STALE_TIME,
    });
};

// The banner of the login page, read before any login.
export const useLoginSiteBanner = () =>
    useQuery({
        queryKey: [siteBannerEndpoints.login],
        queryFn: async ({ signal }) =>
            (await api<SiteBannerContent | undefined>(siteBannerEndpoints.login, { signal })) ?? null,
        staleTime: STALE_TIME,
    });
