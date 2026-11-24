import { Button, PasswordInput, TextInput } from '@mantine/core';
import { isEmail, useForm, UseFormReturnType } from '@mantine/form';
import React, { useEffect, useRef, useState } from 'react';

import { authEndpoints } from '@/api/endpoints';
import LayoutAuth from '@/components/auth/LayoutAuth';
import ProConnectButton from '@/components/auth/ProConnectButton';
import ErrorCard from '@/components/ui/ErrorCard';
import WarningCard from '@/components/ui/WarningCard';
import {
    AUTH_ERROR_MESSAGES,
    AUTH_ERROR_TRACKING_NAMES,
    AuthErrorCause,
    getAuthErrorCause,
} from '@/routes/auth/errors';
import { describeProConnectError } from '@/routes/auth/proconnect-errors';
import { useAuth } from '@/store/slices/auth';
import api, { ApiError, trackPendingSessionClosed } from '@/utils/api';
import { ENVIRONMENT } from '@/utils/constants';
import { trackEvent } from '@/utils/matomo';
import { hashEmail, storePendingProConnectLogin } from '@/utils/proconnect';
import { LoginRedirectState } from '@/utils/ProtectedRoute';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { useMutation, UseMutationResult, useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import classes from './index.module.scss';

interface JwtAuthResponse {
    access: string;
    refresh: string;
}

interface ProConnectEmailHashesResponse {
    emailHashes: string[];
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
} as const;

type LoginErrorCode = keyof typeof LOGIN_ERRORS;

const login = (user: FormValues) => api<JwtAuthResponse>(authEndpoints.login, { method: 'POST', body: user });

const authorizeWithProConnect = () => api<ProConnectAuthorizeResponse>(authEndpoints.proConnectAuthorize);

const PROCONNECT_STORAGE_ERROR_MESSAGE =
    'Votre navigateur bloque le stockage de session, nécessaire à la connexion avec ProConnect. Autorisez-le pour ce site, puis réessayez.';

/**
 * The super admins log in with ProConnect only: their email swaps the password for the ProConnect button.
 * The API sends hashes, so the addresses stay out of the front; empty while ProConnect is off.
 */
const useProConnectRequired = (email: string): boolean => {
    const { data } = useQuery({
        queryKey: [authEndpoints.proConnect],
        queryFn: ({ signal }) => api<ProConnectEmailHashesResponse>(authEndpoints.proConnect, { signal }),
        // once per page load: the list only changes with a deploy of the API
        staleTime: Infinity,
        gcTime: Infinity,
    });
    const [required, setRequired] = useState(false);
    const emailHashes = data?.emailHashes;

    useEffect(() => {
        if (!emailHashes?.length || !email.includes('@')) {
            setRequired(false);
            return;
        }

        let cancelled = false;
        hashEmail(email)
            .then((hash) => !cancelled && setRequired(emailHashes.includes(hash)))
            // no SubtleCrypto outside https: the password form, which the API refuses to a super admin
            .catch(() => !cancelled && setRequired(false));

        return () => {
            cancelled = true;
        };
    }, [email, emailHashes]);

    return required;
};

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

    const proConnectRequired = useProConnectRequired(form.values.email);

    const startProConnect = () => {
        setProConnectErrorMessage(undefined);
        proConnectMutation.mutate();
    };

    const handleSubmit = (values: FormValues) => {
        if (proConnectRequired) {
            startProConnect();
            return;
        }

        mutation.mutate(values);
    };

    return (
        <LayoutAuth>
            {ENVIRONMENT === 'preprod' ? (
                <WarningCard title="Environement de pré-production">
                    <p>Vous êtes actuellement connecté à l&apos;environement de pré-production</p>
                    <p>
                        Pour accéder à la version classique, veuillez cliquer ci-dessous:
                        <Button mt="md" fullWidth component={Link} to="https://aigle.beta.gouv.fr/">
                            AIGLE
                        </Button>
                    </p>
                </WarningCard>
            ) : null}

            <form className={classes.form} onSubmit={form.onSubmit(handleSubmit)}>
                {errorMessage ? <ErrorCard className={classes['error-card']}>{errorMessage}</ErrorCard> : null}
                <TextInput
                    mt="md"
                    withAsterisk
                    label="Email"
                    placeholder="jean.dupont@email.com"
                    key={form.key('email')}
                    {...form.getInputProps('email')}
                />
                {proConnectRequired ? (
                    <div className={classes.proconnect}>
                        <p className={classes['proconnect-notice']}>
                            Les super-administrateurs se connectent avec ProConnect.
                        </p>
                        {proConnectErrorMessage ? (
                            <ErrorCard className={classes['proconnect-error-card']}>{proConnectErrorMessage}</ErrorCard>
                        ) : null}
                        <ProConnectButton
                            onClick={startProConnect}
                            // stays disabled while the browser leaves for ProConnect
                            disabled={
                                proConnectMutation.isPending ||
                                (proConnectMutation.isSuccess && !proConnectErrorMessage)
                            }
                        />
                    </div>
                ) : (
                    <>
                        <PasswordInput
                            mt="md"
                            withAsterisk
                            label="Mot de passe"
                            placeholder="••••••••"
                            key={form.key('password')}
                            {...form.getInputProps('password')}
                        />
                        <div className={classes['reset-password-link-container']}>
                            <Link
                                className={classes['reset-password-link']}
                                to={`/reset-password?email=${encodeURIComponent(form.getValues().email)}`}
                            >
                                Mot de passe oublié ?
                            </Link>
                        </div>
                        <div className="form-actions">
                            <Button
                                type="submit"
                                disabled={mutation.status === 'pending'}
                                loading={mutation.status === 'pending'}
                            >
                                Connexion
                            </Button>
                        </div>
                    </>
                )}
            </form>
        </LayoutAuth>
    );
};

export default Component;
