import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { getStoredUserGroupUuid } from '@/utils/scope';

// the commune as its suggestion showed it: uuid, name and INSEE code
export interface ParcelSearchCommune {
    value: string;
    label: string;
    description?: string;
}

interface RememberedCommune {
    userUuid: string;
    commune: ParcelSearchCommune;
}

interface StoredCommune extends RememberedCommune {
    // the group a super admin was viewing as: outside it, the API refuses the commune (403)
    userGroupUuid?: string;
}

interface ParcelSearchState {
    rememberedCommune?: StoredCommune;

    rememberCommune: (rememberedCommune?: RememberedCommune) => void;
    getRememberedCommune: (userUuid?: string) => ParcelSearchCommune | null;
}

const useParcelSearch = create<ParcelSearchState>()(
    persist(
        (set, get) => ({
            rememberCommune: (rememberedCommune) => {
                set(() => ({
                    rememberedCommune: rememberedCommune && {
                        ...rememberedCommune,
                        userGroupUuid: getStoredUserGroupUuid(),
                    },
                }));
            },
            getRememberedCommune: (userUuid) => {
                const { rememberedCommune } = get();

                // on a shared browser, an agent must not inherit the previous one's commune
                if (
                    !userUuid ||
                    rememberedCommune?.userUuid !== userUuid ||
                    rememberedCommune.userGroupUuid !== getStoredUserGroupUuid()
                ) {
                    return null;
                }

                return rememberedCommune.commune;
            },
        }),
        {
            name: 'parcel-search',
        },
    ),
);

export { useParcelSearch };
