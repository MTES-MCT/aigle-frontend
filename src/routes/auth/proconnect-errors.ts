import {
    AUTH_ERROR_MESSAGES,
    AUTH_ERROR_TRACKING_NAMES,
    AuthErrorCause,
    getAuthErrorCause,
} from '@/routes/auth/errors';
import { ApiError } from '@/utils/api';

// The codes /auth/proconnect/ answers with.
const PROCONNECT_ERRORS = {
    PROCONNECT_NOT_ALLOWED: {
        message:
            'La connexion avec ProConnect est réservée aux super-administrateurs d’Aigle, et ce compte ProConnect n’en fait pas partie.',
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
