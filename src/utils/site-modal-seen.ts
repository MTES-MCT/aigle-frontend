// The revision of the site modal each user of this browser has closed: { [userUuid]: revision }.
const STORAGE_KEY = 'aigle.site-modal-seen';

const getSeenRevisions = (): Record<string, string> => {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch {
        return {};
    }
};

export const hasSeenSiteModal = (userUuid: string, revision: string) => getSeenRevisions()[userUuid] === revision;

export const markSiteModalSeen = (userUuid: string, revision: string) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...getSeenRevisions(), [userUuid]: revision }));
    } catch {
        // no storage: it shows again on the next load
    }
};
