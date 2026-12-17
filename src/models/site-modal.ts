import { Timestamped, Uuided } from '@/models/data';

export const SITE_MODAL_AUDIENCES = ['ALL', 'USER_GROUPS'] as const;
export type SiteModalAudience = (typeof SITE_MODAL_AUDIENCES)[number];

export const SITE_MODAL_AUDIENCE_LABELS: Record<SiteModalAudience, string> = {
    ALL: 'Tous les utilisateurs',
    USER_GROUPS: 'Les membres de certains groupes',
};

export interface SiteModalLink {
    label: string;
    // an absolute url, opened in a new tab, or a path of the app (« /control-plan »)
    url: string;
}

export interface SiteModalContent {
    title: string;
    // Sanitized HTML from the admin rich text editor.
    body: string;
    links: SiteModalLink[];
}

// GET site-modal/current/: what the user is to be shown
export interface SiteModalCurrent extends SiteModalContent {
    // the browser remembers the revision each user has seen
    revision: string;
}

export interface SiteModalUserGroup {
    uuid: string;
    name: string;
}

export interface SiteModal extends SiteModalContent, Uuided, Timestamped {
    visible: boolean;
    audience: SiteModalAudience;
    userGroups: SiteModalUserGroup[];
    // "YYYY-MM-DD", the first day it is no longer shown (Paris date)
    expiresOn: string | null;
    expired: boolean;
}

export interface SiteModalInput extends SiteModalContent {
    visible: boolean;
    audience: SiteModalAudience;
    userGroupUuids: string[];
    expiresOn: string | null;
    // shown again to the users who have already seen it
    showAgain: boolean;
}

export const isAppPath = (url: string) => url.startsWith('/') && !url.startsWith('//');
