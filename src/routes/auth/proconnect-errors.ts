import {
    AUTH_ERROR_MESSAGES,
    AUTH_ERROR_TRACKING_NAMES,
    AuthErrorCause,
    getAuthErrorCause,
} from '@/routes/auth/errors';
import { ApiError } from '@/utils/api';

// The codes /auth/proconnect/ answers with.
const PROCONNECT_ERRORS = {
    PROCONNECT_NO_ACCOUNT: {
        message:
            'Aucun compte AIGLE n’est associé à l’adresse électronique de ce compte ProConnect. Votre compte AIGLE utilise peut-être une autre adresse : demandez à l’administrateur de votre structure de la mettre à jour.',
        trackingName: 'Aucun compte',
    },
    // a super admin account missing its role or its place in the server's list
    PROCONNECT_NOT_ALLOWED: {
        message: 'Ce compte de super-administrateur n’est pas autorisé sur ce serveur.',
        trackingName: 'Non autorisée',
    },
    PROCONNECT_FAILED: {
        message: 'La connexion avec ProConnect a échoué. Réessayez.',
        trackingName: 'Échec',
    },
    PROCONNECT_UNAVAILABLE: {
        message: 'La connexion avec ProConnect est momentanément indisponible. Réessayez dans quelques instants.',
        trackingName: 'Indisponible',
    },
    ACCOUNT_INACTIVE: { message: 'Ce compte est inactif.', trackingName: 'Compte désactivé' },
    ACCOUNT_DEACTIVATED: { message: 'Votre compte est désactivé.', trackingName: 'Compte désactivé' },
} as const;

type ProConnectErrorCode = keyof typeof PROCONNECT_ERRORS;

const getProConnectErrorCode = (error: unknown): ProConnectErrorCode | undefined => {
    const body = error instanceof ApiError ? error.body : undefined;
    const code = body && typeof body === 'object' ? (body as { code?: unknown }).code : undefined;
    return typeof code === 'string' && code in PROCONNECT_ERRORS ? (code as ProConnectErrorCode) : undefined;
};

interface ProConnectErrorDescription {
    message: string;
    trackingName: string;
}

/** Sent with a refused account: ends the ProConnect session, so that another ProConnect account can be used. */
export const getProConnectLogoutUrl = (error: unknown): string | undefined => {
    const body = error instanceof ApiError ? error.body : undefined;
    const logoutUrl = body && typeof body === 'object' ? (body as { logoutUrl?: unknown }).logoutUrl : undefined;
    if (typeof logoutUrl !== 'string') {
        return undefined;
    }

    // an href: https only (a local provider in development)
    const safe = logoutUrl.startsWith('https://') || (import.meta.env.DEV && logoutUrl.startsWith('http://'));
    return safe ? logoutUrl : undefined;
};

export const describeProConnectError = (error: unknown): ProConnectErrorDescription => {
    const code = getProConnectErrorCode(error);
    if (code) {
        return PROCONNECT_ERRORS[code];
    }

    const cause: AuthErrorCause = getAuthErrorCause(error);
    // A 400 without a code: the return page sent an incomplete request.
    return cause === 'rejected'
        ? PROCONNECT_ERRORS.PROCONNECT_FAILED
        : { message: AUTH_ERROR_MESSAGES[cause], trackingName: AUTH_ERROR_TRACKING_NAMES[cause] };
};

// ProConnect came back without a code: the user cancelled, or this tab did not start the login.
export const PROCONNECT_RETURN_ERRORS = {
    cancelled: {
        message: 'La connexion avec ProConnect a été interrompue. Recommencez depuis la page de connexion.',
        trackingName: 'Interrompue',
    },
    expired: {
        message:
            'La connexion avec ProConnect a expiré, ou a été lancée depuis un autre onglet. Recommencez depuis la page de connexion.',
        trackingName: 'Expirée',
    },
} as const;

/** The password routes once ProConnect is required of everyone (`PROCONNECT_REQUIRED`). */
export const isProConnectRequiredError = (error: unknown): boolean => {
    const body = error instanceof ApiError ? error.body : undefined;
    return !!body && typeof body === 'object' && (body as { code?: unknown }).code === 'PROCONNECT_REQUIRED';
};
