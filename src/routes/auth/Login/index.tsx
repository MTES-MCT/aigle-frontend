import { isEmail, useForm, UseFormReturnType } from '@mantine/form';
import React, { useEffect, useRef, useState } from 'react';

import { authEndpoints } from '@/api/endpoints';
import LayoutAuth from '@/components/auth/LayoutAuth';
import ProConnectButton from '@/components/auth/ProConnectButton';
import Input from '@/components/dsfr/Input';
import PasswordInput from '@/components/dsfr/PasswordInput';
import { SiteBannerNotice } from '@/components/SiteBanner';
import Loader from '@/components/ui/Loader';
import { getLoginMode, useProConnectStatus } from '@/hooks/useProConnectStatus';
import { useLoginSiteBanner } from '@/hooks/useSiteBanner';
import {
    AUTH_ERROR_MESSAGES,
    AUTH_ERROR_TRACKING_NAMES,
    AuthErrorCause,
    getAuthErrorCause,
    toFieldError,
} from '@/routes/auth/errors';
import { describeProConnectError } from '@/routes/auth/proconnect-errors';
import { useAuth } from '@/store/slices/auth';
import api, { ApiError, trackPendingSessionClosed } from '@/utils/api';
import { ENVIRONMENT } from '@/utils/constants';
import { trackEvent } from '@/utils/matomo';
import { storePendingProConnectLogin } from '@/utils/proconnect';
import { LoginRedirectState } from '@/utils/ProtectedRoute';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { useMutation, UseMutationResult } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import classes from './index.module.scss';

interface JwtAuthResponse {
    access: string;
    refresh: string;
}

interface ProConnectAuthorizeResponse {
    authorizationUrl: string;
    flow: string;
}

interface FormValues {
    email: string;
    password: string;
}

interface ErrorBody {
    detail?: string;
    nonFieldErrors?: string[];
    code?: unknown;
}

const LOGIN_ERRORS = {
    INVALID_CREDENTIALS: {
        message: 'Aucun compte actif trouvé avec ces identifiants.',
        trackingName: 'Identifiants invalides',
    },
    ACCOUNT_INACTIVE: { message: 'Ce compte est inactif.', trackingName: 'Compte désactivé' },
    ACCOUNT_DEACTIVATED: { message: 'Votre compte est désactivé.', trackingName: 'Compte désactivé' },
    // ProConnect required of everyone: the page offered the password before knowing it
    PROCONNECT_REQUIRED: {
        message: 'La connexion à AIGLE se fait désormais avec ProConnect.',
        trackingName: 'ProConnect exigé',
    },
} as const;

type LoginErrorCode = keyof typeof LOGIN_ERRORS;

const login = (user: FormValues) => api<JwtAuthResponse>(authEndpoints.login, { method: 'POST', body: user });

const authorizeWithProConnect = () => api<ProConnectAuthorizeResponse>(authEndpoints.proConnectAuthorize);

const PROCONNECT_STORAGE_ERROR_MESSAGE =
    'Votre navigateur bloque le stockage de session, nécessaire à la connexion avec ProConnect. Autorisez-le pour ce site, puis réessayez.';

const getRejectionBody = (error: unknown): ErrorBody | undefined => {
    const body = error instanceof ApiError ? error.body : undefined;
    return body && typeof body === 'object' ? (body as ErrorBody) : undefined;
};

const getLoginErrorCode = (error: unknown): LoginErrorCode | undefined => {
    const code = getRejectionBody(error)?.code;
    return typeof code === 'string' && Object.keys(LOGIN_ERRORS).includes(code) ? (code as LoginErrorCode) : undefined;
};

// Fallback for an API that sends no code: only its French message tells the account state.
const DEACTIVATED_ACCOUNT_MESSAGE = /désactivé|inactif/i;

const getLoginTrackingName = (error: unknown, cause: AuthErrorCause): string => {
    if (cause !== 'rejected') {
        return AUTH_ERROR_TRACKING_NAMES[cause];
    }

    const code = getLoginErrorCode(error);
    if (code) {
        return LOGIN_ERRORS[code].trackingName;
    }

    const nonFieldError = getRejectionBody(error)?.nonFieldErrors?.[0];
    if (nonFieldError) {
        return DEACTIVATED_ACCOUNT_MESSAGE.test(nonFieldError) ? 'Compte désactivé' : 'Identifiants invalides';
    }

    return error instanceof ApiError && error.status === 401 ? 'Identifiants invalides' : 'Requête invalide';
};

const getLoginErrorMessage = (error: unknown, cause: AuthErrorCause): string => {
    if (cause !== 'rejected') {
        return AUTH_ERROR_MESSAGES[cause];
    }

    const code = getLoginErrorCode(error);
    if (code) {
        return LOGIN_ERRORS[code].message;
    }

    const body = getRejectionBody(error);
    return body?.nonFieldErrors?.[0] ?? body?.detail ?? 'Identifiants invalides';
};

const Component: React.FC = () => {
    const { setAccessToken, setRefreshToken } = useAuth();
    const [errorMessage, setErrorMessage] = useState<string>();
    const failedSubmitsRef = useRef(0);
    const location = useLocation();
    const navigate = useNavigate();
    const [proConnectErrorMessage, setProConnectErrorMessage] = useState<string>();
    // the password was refused for that reason: the status read on load is out of date
    const [proConnectRequiredByApi, setProConnectRequiredByApi] = useState(false);
    const { data: proConnectStatus, isPending: isProConnectStatusPending } = useProConnectStatus();
    const loginMode = proConnectRequiredByApi ? 'proconnect' : getLoginMode(proConnectStatus);

    useEffect(() => {
        trackPendingSessionClosed();
    }, []);

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues: {
            email: '',
            password: '',
        },

        validate: {
            email: isEmail("Le format de l'adresse mail est invalide"),
        },
    });

    const mutation: UseMutationResult<JwtAuthResponse, Error, FormValues> = useMutation({
        mutationFn: login,
        onSuccess: (data) => {
            trackEvent(TRACKING_CATEGORIES.account, 'Connexion tentée', 'Réussie', failedSubmitsRef.current);

            // Back to the page that sent the user here, before the bootstrap reads the url.
            const from = (location.state as LoginRedirectState | null)?.from;
            if (from) {
                navigate(`${from.pathname}${from.search}${from.hash}`, { replace: true });
            }

            setAccessToken(data.access);
            setRefreshToken(data.refresh);
        },
        onError: (error) => {
            const cause = getAuthErrorCause(error);

            failedSubmitsRef.current += 1;
            trackEvent(TRACKING_CATEGORIES.account, 'Connexion tentée', getLoginTrackingName(error, cause));
            setErrorMessage(getLoginErrorMessage(error, cause));

            if (getLoginErrorCode(error) === 'PROCONNECT_REQUIRED') {
                setProConnectRequiredByApi(true);
                return;
            }

            const body = getRejectionBody(error);
            if (body) {
                form.setErrors(body as Record<string, string>);
            }
        },
    });

    const proConnectMutation = useMutation({
        mutationFn: authorizeWithProConnect,
        onSuccess: ({ authorizationUrl, flow }) => {
            if (!storePendingProConnectLogin({ flow, from: (location.state as LoginRedirectState | null)?.from })) {
                trackEvent(TRACKING_CATEGORIES.account, 'Connexion ProConnect', 'Stockage indisponible');
                setProConnectErrorMessage(PROCONNECT_STORAGE_ERROR_MESSAGE);
                return;
            }

            trackEvent(TRACKING_CATEGORIES.account, 'Connexion ProConnect', 'Lancée');
            window.location.assign(authorizationUrl);
        },
        onError: (error) => {
            const { message, trackingName } = describeProConnectError(error);
            trackEvent(TRACKING_CATEGORIES.account, 'Connexion ProConnect', trackingName);
            setProConnectErrorMessage(message);
        },
    });

    // A back from ProConnect restores this page from the bfcache, button still disabled.
    const { reset: resetProConnect } = proConnectMutation;
    useEffect(() => {
        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) {
                resetProConnect();
            }
        };

        window.addEventListener('pageshow', onPageShow);
        return () => window.removeEventListener('pageshow', onPageShow);
    }, [resetProConnect]);

    const { data: banner } = useLoginSiteBanner();

    const startProConnect = () => {
        setProConnectErrorMessage(undefined);
        proConnectMutation.mutate();
    };

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    const errorAlert = errorMessage ? (
        <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-3w" role="alert">
            <p>{errorMessage}</p>
        </div>
    ) : null;

    const passwordForm = (
        <form noValidate onSubmit={form.onSubmit(handleSubmit)}>
            {errorAlert}

            <p className="fr-text--sm fr-mb-2w">Tous les champs sont obligatoires.</p>

            <Input
                label="Adresse électronique"
                hint="Format attendu : nom@domaine.fr"
                type="email"
                name="email"
                autoComplete="username"
                spellCheck={false}
                aria-required
                value={form.values.email}
                onChange={(event) => form.setFieldValue('email', event.currentTarget.value)}
                error={toFieldError(form.errors.email)}
            />
            <PasswordInput
                label="Mot de passe"
                name="password"
                autoComplete="current-password"
                aria-required
                value={form.values.password}
                onChange={(event) => form.setFieldValue('password', event.currentTarget.value)}
                error={toFieldError(form.errors.password)}
            >
                <p>
                    <Link className="fr-link" to={`/reset-password?email=${encodeURIComponent(form.values.email)}`}>
                        Mot de passe oublié ?
                    </Link>
                </p>
            </PasswordInput>
            <ul className="fr-btns-group">
                <li>
                    <button className="fr-btn fr-mt-2v" type="submit" disabled={mutation.isPending}>
                        {mutation.isPending ? 'Connexion…' : 'Se connecter'}
                    </button>
                </li>
            </ul>
        </form>
    );

    const proConnect = (
        <div className={classes.proconnect}>
            {proConnectErrorMessage ? (
                <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-3w" role="alert">
                    <p>{proConnectErrorMessage}</p>
                </div>
            ) : null}
            <ProConnectButton
                onClick={startProConnect}
                // stays disabled while the browser leaves for ProConnect
                disabled={proConnectMutation.isPending || (proConnectMutation.isSuccess && !proConnectErrorMessage)}
            />
        </div>
    );

    const renderContent = () => {
        if (isProConnectStatusPending && !proConnectRequiredByApi) {
            return <Loader />;
        }

        if (loginMode === 'proconnect') {
            return (
                <>
                    {errorAlert}
                    <p>Connectez-vous avec ProConnect, à l’aide de votre adresse électronique professionnelle.</p>
                    {proConnect}
                </>
            );
        }

        return (
            <>
                {loginMode === 'proconnect-or-password' ? (
                    <>
                        <h2 className="fr-h5">Se connecter avec ProConnect</h2>
                        <p className="fr-text--sm">Obligatoire pour les super-administrateurs.</p>
                        {proConnect}
                        <p className="fr-hr-or">ou</p>
                        <h2 className="fr-h5">Se connecter avec son compte</h2>
                    </>
                ) : null}
                {passwordForm}
            </>
        );
    };

    return (
        <LayoutAuth
            title="Connexion"
            heading="Connexion à AIGLE"
            notice={banner ? <SiteBannerNotice banner={banner} /> : null}
        >
            {ENVIRONMENT === 'preprod' ? (
                <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-4w">
                    <p>
                        Environnement de pré-production. La version classique est sur{' '}
                        <a className="fr-link fr-link--sm" href="https://aigle.beta.gouv.fr/">
                            aigle.beta.gouv.fr
                        </a>
                        .
                    </p>
                </div>
            ) : null}

            {renderContent()}
        </LayoutAuth>
    );
};

export default Component;
