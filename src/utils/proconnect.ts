import type { LoginRedirectState } from '@/utils/ProtectedRoute';

// The tab that starts a login keeps what the API needs back, and the page to return to.
const PENDING_LOGIN_STORAGE_KEY = 'aigle.proconnect-login';

/** SHA-256 hex of the email as the API hashes it (`/auth/proconnect/`): trimmed, lowercased. */
export const hashEmail = async (email: string): Promise<string> => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export interface PendingProConnectLogin {
    flow: string;
    from?: LoginRedirectState['from'];
}

/** False when the tab cannot keep it: the return from ProConnect would then fail. */
export const storePendingProConnectLogin = (pendingLogin: PendingProConnectLogin): boolean => {
    try {
        sessionStorage.setItem(PENDING_LOGIN_STORAGE_KEY, JSON.stringify(pendingLogin));
        return true;
    } catch {
        return false;
    }
};

/** Read once: a reload of the return page must not replay a code ProConnect only accepts once. */
export const takePendingProConnectLogin = (): PendingProConnectLogin | undefined => {
    try {
        const stored = sessionStorage.getItem(PENDING_LOGIN_STORAGE_KEY);
        sessionStorage.removeItem(PENDING_LOGIN_STORAGE_KEY);
        const pendingLogin = stored ? (JSON.parse(stored) as PendingProConnectLogin) : undefined;
        return typeof pendingLogin?.flow === 'string' ? pendingLogin : undefined;
    } catch {
        return undefined;
    }
};
