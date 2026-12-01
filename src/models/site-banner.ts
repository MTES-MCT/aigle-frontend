import { Timestamped, Uuided } from '@/models/data';

// the generic DSFR notice types
export const SITE_BANNER_TYPES = ['INFO', 'WARNING', 'ALERT'] as const;
export type SiteBannerType = (typeof SITE_BANNER_TYPES)[number];

export const SITE_BANNER_TYPE_LABELS: Record<SiteBannerType, string> = {
    INFO: 'Information',
    WARNING: 'Avertissement',
    ALERT: 'Alerte',
};

export const SITE_BANNER_PLACEMENTS = ['APP', 'LOGIN', 'APP_AND_LOGIN'] as const;
export type SiteBannerPlacement = (typeof SITE_BANNER_PLACEMENTS)[number];

export const SITE_BANNER_PLACEMENT_LABELS: Record<SiteBannerPlacement, string> = {
    APP: 'Sur toutes les pages de l’application',
    LOGIN: 'Sur la page de connexion',
    APP_AND_LOGIN: 'Sur la page de connexion et toutes les pages de l’application',
};

export const isShownInApp = (placement: SiteBannerPlacement) => placement !== 'LOGIN';

export interface SiteBannerLink {
    label: string;
    url: string;
}

export interface SiteBannerContent {
    title: string;
    // Sanitized HTML from the admin rich text editor.
    body: string;
    bannerType: SiteBannerType;
    links: SiteBannerLink[];
}

export interface SiteBanner extends SiteBannerContent, Uuided, Timestamped {
    visible: boolean;
    placement: SiteBannerPlacement;
}

export interface SiteBannerInput extends SiteBannerContent {
    visible: boolean;
    placement: SiteBannerPlacement;
}
