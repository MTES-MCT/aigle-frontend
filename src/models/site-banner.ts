import { Timestamped, Uuided } from '@/models/data';

// the generic DSFR notice types
export const SITE_BANNER_TYPES = ['INFO', 'WARNING', 'ALERT'] as const;
export type SiteBannerType = (typeof SITE_BANNER_TYPES)[number];

export const SITE_BANNER_TYPE_LABELS: Record<SiteBannerType, string> = {
    INFO: 'Information',
    WARNING: 'Avertissement',
    ALERT: 'Alerte',
};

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
}

export interface SiteBannerInput extends SiteBannerContent {
    visible: boolean;
}
