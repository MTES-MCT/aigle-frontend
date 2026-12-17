import { authEndpoints } from '@/api/endpoints';
import { ProConnectStatus } from '@/models/proconnect';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';

// What the login and password pages offer: ProConnect only, ProConnect and the password, or the password.
export const useProConnectStatus = () =>
    useQuery({
        queryKey: [authEndpoints.proConnect],
        queryFn: ({ signal }) => api<ProConnectStatus>(authEndpoints.proConnect, { signal }),
        staleTime: 60 * 1000,
    });

export type LoginMode = 'password' | 'proconnect-or-password' | 'proconnect';

export const getLoginMode = (status?: ProConnectStatus): LoginMode => {
    if (!status?.enabled) {
        return 'password';
    }

    return status.requiredForAllUsers ? 'proconnect' : 'proconnect-or-password';
};
