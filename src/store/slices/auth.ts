import { authEndpoints } from '@/api/endpoints';
import { GeoZone, GeoZoneType } from '@/models/geo/geo-zone';
import { User } from '@/models/user';
import { FeatureFlag, UserGroupType } from '@/models/user-group';
import { resetBrevo } from '@/utils/brevo';
import { clearStoredUserGroupUuid } from '@/utils/scope';
import * as Sentry from '@sentry/react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
    accessToken?: string;
    refreshToken?: string;
    userMe?: User;
    // Set by a ProConnect login: ends the ProConnect session too, which would otherwise log the next
    // click on its button straight back in.
    proConnectLogoutUrl?: string;

    setAccessToken: (accessToken?: string) => void;
    setRefreshToken: (refreshToken: string) => void;
    setProConnectLogoutUrl: (proConnectLogoutUrl?: string) => void;
    setUser: (userMe?: User) => void;
    // Reloads the page, or loads `redirectTo` when given. A deliberate logout (`endProConnectSession`)
    // of a ProConnect session goes through ProConnect, which comes back to /login.
    logout: (options?: LogoutOptions) => Promise<void>;
    getUserGroupType: () => UserGroupType;
    hasFeatureFlag: (featureFlag: FeatureFlag) => boolean;
    // internal users have it whatever their groups hold, as long as they belong to one: a plan is a group's
    canAccessControlPlan: () => boolean;
    getAccessibleGeozones: (geoZoneType?: GeoZoneType) => GeoZone[];

    isAuthenticated: () => boolean;
}

interface LogoutOptions {
    redirectTo?: string;
    endProConnectSession?: boolean;
}

// fetch nu plutôt que le client `api` : celui-ci importe ce store, et la révocation
// est le seul appel réseau qu'il fait. Elle ne porte que le refresh token, pas d'en-tête
// d'authentification.
const revokeRefreshToken = async (refreshToken?: string): Promise<void> => {
    if (!refreshToken) {
        return;
    }

    try {
        await fetch(`${import.meta.env.VITE_API_BASE_URL as string}${authEndpoints.logout}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh: refreshToken }),
        });
    } catch {
        // Hors ligne ou API injoignable : la déconnexion locale doit aboutir malgré tout.
    }
};

const useAuth = create<AuthState>()(
    persist(
        (set, get) => ({
            setAccessToken: (accessToken) => {
                set(() => ({
                    accessToken,
                }));
            },
            setRefreshToken: (refreshToken) => {
                set(() => ({
                    refreshToken,
                }));
            },
            setProConnectLogoutUrl: (proConnectLogoutUrl) => {
                set(() => ({
                    proConnectLogoutUrl,
                }));
            },
            setUser: (userMe?: User) => {
                set(() => ({
                    userMe,
                }));
                Sentry.setUser(userMe ? { id: userMe.uuid, email: userMe.email, userRole: userMe.userRole } : null);
            },
            logout: async ({ redirectTo, endProConnectSession = false }: LogoutOptions = {}) => {
                const { proConnectLogoutUrl } = get();

                // Attendu avant le reload, qui annulerait la requête : sans révocation
                // serveur, une copie du refresh token resterait valable une semaine.
                await revokeRefreshToken(get().refreshToken);

                set(() => ({
                    refreshToken: undefined,
                    accessToken: undefined,
                    userMe: undefined,
                    proConnectLogoutUrl: undefined,
                }));
                clearStoredUserGroupUuid();
                resetBrevo();

                // Not on an expired session: ProConnect may refuse the expired id token it carries.
                if (endProConnectSession && proConnectLogoutUrl) {
                    window.location.assign(proConnectLogoutUrl);
                } else if (redirectTo) {
                    window.location.assign(redirectTo);
                } else {
                    window.location.reload();
                }
            },
            getUserGroupType: () => {
                const userMe = get().userMe;

                if (!userMe) {
                    return 'COLLECTIVITY';
                }

                if (userMe.userUserGroups.find(({ userGroup }) => userGroup.userGroupType === 'DDTM')) {
                    return 'DDTM';
                }

                return 'COLLECTIVITY';
            },
            hasFeatureFlag: (featureFlag: FeatureFlag) => {
                // A session persisted before feature flags existed has no list yet, and
                // gets one back on the next /users/me.
                return get().userMe?.featureFlags?.includes(featureFlag) === true;
            },
            canAccessControlPlan: () =>
                (get().userMe?.isStaff === true && !!get().userMe?.userUserGroups.length) ||
                get().hasFeatureFlag('PLAN_DE_CONTROLE'),
            getAccessibleGeozones: (geoZoneType?: GeoZoneType) => {
                const userMe = get().userMe;

                if (!userMe) {
                    return [];
                }

                const geoZones = userMe.userUserGroups.flatMap(({ userGroup }) => userGroup.geoZones);

                if (geoZoneType) {
                    return geoZones.filter((geoZone) => geoZone.geoZoneType === geoZoneType);
                }

                return geoZones;
            },
            isAuthenticated: () => !!get().accessToken,
        }),
        {
            name: 'auth',
        },
    ),
);

export { useAuth };
