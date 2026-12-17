import { Button } from '@mantine/core';
import clsx from 'clsx';
import React, { useEffect, useRef, useState } from 'react';

import { authEndpoints } from '@/api/endpoints';
import LayoutAuth from '@/components/auth/LayoutAuth';
import ErrorCard from '@/components/ui/ErrorCard';
import Loader from '@/components/ui/Loader';
import {
    describeProConnectError,
    getProConnectLogoutUrl,
    PROCONNECT_RETURN_ERRORS,
} from '@/routes/auth/proconnect-errors';
import { useAuth } from '@/store/slices/auth';
import api from '@/utils/api';
import { trackEvent } from '@/utils/matomo';
import { takePendingProConnectLogin } from '@/utils/proconnect';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { Link, useNavigate } from 'react-router-dom';
import classes from './index.module.scss';

interface ProConnectLoginResponse {
    access: string;
    refresh: string;
    logoutUrl: string;
}

interface ErrorDescription {
    message: string;
    trackingName: string;
}

/** Where ProConnect sends the browser back (the redirect URI declared to it), with `code` and `state`. */
const Component: React.FC = () => {
    const { setAccessToken, setRefreshToken, setProConnectLogoutUrl } = useAuth();
    const navigate = useNavigate();
    const [errorMessage, setErrorMessage] = useState<string>();
    const [logoutUrl, setLogoutUrl] = useState<string>();
    // StrictMode runs the effect twice: ProConnect accepts a code once.
    const startedRef = useRef(false);

    useEffect(() => {
        if (startedRef.current) {
            return;
        }
        startedRef.current = true;

        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const state = params.get('state');
        // RFC 9207: the API checks it is ProConnect's
        const iss = params.get('iss');
        const pendingLogin = takePendingProConnectLogin();
        // Out of the history: a reload or a back must not replay the code.
        navigate(window.location.pathname, { replace: true });

        const fail = ({ message, trackingName }: ErrorDescription) => {
            trackEvent(TRACKING_CATEGORIES.account, 'Connexion ProConnect', trackingName);
            setErrorMessage(message);
        };

        if (!code || !state) {
            fail(PROCONNECT_RETURN_ERRORS.cancelled);
            return;
        }
        if (!pendingLogin) {
            fail(PROCONNECT_RETURN_ERRORS.expired);
            return;
        }

        api<ProConnectLoginResponse>(authEndpoints.proConnectLogin, {
            method: 'POST',
            body: { code, state, flow: pendingLogin.flow, ...(iss ? { iss } : {}) },
        })
            .then(({ access, refresh, logoutUrl }) => {
                trackEvent(TRACKING_CATEGORIES.account, 'Connexion ProConnect', 'Réussie');

                // Back to the page that sent the user to /login, before the bootstrap reads the url.
                const { from } = pendingLogin;
                if (from) {
                    navigate(`${from.pathname}${from.search}${from.hash}`, { replace: true });
                }

                setProConnectLogoutUrl(logoutUrl);
                setRefreshToken(refresh);
                setAccessToken(access);
            })
            .catch((error: unknown) => {
                setLogoutUrl(getProConnectLogoutUrl(error));
                fail(describeProConnectError(error));
            });
    }, [navigate, setAccessToken, setRefreshToken, setProConnectLogoutUrl]);

    return (
        <LayoutAuth title="Connexion avec ProConnect">
            {errorMessage ? (
                <div className={classes.content}>
                    <ErrorCard title="Connexion avec ProConnect impossible">{errorMessage}</ErrorCard>
                    {logoutUrl ? (
                        // ProConnect would otherwise log the same account straight back in
                        <Button component="a" href={logoutUrl} mt="md">
                            Se connecter avec un autre compte ProConnect
                        </Button>
                    ) : (
                        <Button component={Link} to="/login" mt="md">
                            Retour à la connexion
                        </Button>
                    )}
                </div>
            ) : (
                <div className={clsx(classes.content, classes.pending)}>
                    <Loader />
                    <p>Connexion avec ProConnect en cours…</p>
                </div>
            )}
        </LayoutAuth>
    );
};

export default Component;
