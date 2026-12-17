import { isEmail, useForm, UseFormReturnType } from '@mantine/form';
import React, { useState } from 'react';

import { authEndpoints } from '@/api/endpoints';
import LayoutAuth from '@/components/auth/LayoutAuth';
import ProConnectOnly from '@/components/auth/ProConnectOnly';
import Input from '@/components/dsfr/Input';
import { getLoginMode, useProConnectStatus } from '@/hooks/useProConnectStatus';
import { AUTH_ERROR_MESSAGES, AUTH_ERROR_TRACKING_NAMES, getAuthErrorCause, toFieldError } from '@/routes/auth/errors';
import { isProConnectRequiredError } from '@/routes/auth/proconnect-errors';
import api, { ApiError } from '@/utils/api';
import { trackEvent } from '@/utils/matomo';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { useMutation, UseMutationResult } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';

const BackToLogin: React.FC = () => (
    <p className="fr-mt-4w fr-mb-0">
        <Link className="fr-link fr-icon-arrow-left-line fr-link--icon-left" to="/login">
            Retour à la connexion
        </Link>
    </p>
);

interface SuccessProps {
    email: string;
}

const Success: React.FC<SuccessProps> = ({ email }) => (
    <LayoutAuth title="Mot de passe oublié" heading="Mot de passe oublié">
        <div className="fr-alert fr-alert--success" role="status">
            <h2 className="fr-alert__title">Courriel envoyé</h2>
            <p>
                Si <b>{email}</b> est l’adresse d’un compte AIGLE, un lien pour choisir un nouveau mot de passe vient
                d’y être envoyé.
            </p>
        </div>
        <BackToLogin />
    </LayoutAuth>
);

interface FormValues {
    email: string;
}

const resetPassword = async (user: FormValues) => {
    await api(authEndpoints.resetPassword, { method: 'POST', body: user });
};

const trackResetRequested = (name: string) =>
    trackEvent(TRACKING_CATEGORIES.account, 'Réinitialisation demandée', name);

const Component: React.FC = () => {
    const [searchParams] = useSearchParams();
    const [errorMessage, setErrorMessage] = useState<string>();
    const { data: proConnectStatus } = useProConnectStatus();
    const [proConnectRequiredByApi, setProConnectRequiredByApi] = useState(false);

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues: {
            email: searchParams.get('email') || '',
        },
        validate: {
            email: isEmail("Le format de l'adresse mail est invalide"),
        },
    });

    const mutation: UseMutationResult<void, Error, FormValues> = useMutation({
        mutationFn: resetPassword,
        // The API answers the same whether the address has an account or not.
        onSuccess: () => trackResetRequested('Envoyée'),
        onError: (error) => {
            if (isProConnectRequiredError(error)) {
                setProConnectRequiredByApi(true);
                return;
            }

            const cause = getAuthErrorCause(error);

            if (cause !== 'rejected') {
                trackResetRequested(AUTH_ERROR_TRACKING_NAMES[cause]);
                setErrorMessage(AUTH_ERROR_MESSAGES[cause]);
                return;
            }

            trackResetRequested('Adresse invalide');
            setErrorMessage('Adresse email invalide');
            if (error instanceof ApiError && error.body && typeof error.body === 'object') {
                form.setErrors(error.body as Record<string, string>);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    if (proConnectRequiredByApi || getLoginMode(proConnectStatus) === 'proconnect') {
        return <ProConnectOnly heading={'Mot de passe oublié'} />;
    }

    if (mutation.status === 'success') {
        return <Success email={form.getValues().email} />;
    }

    return (
        <LayoutAuth title="Mot de passe oublié" heading="Mot de passe oublié">
            <p className="fr-mb-3w">
                Saisissez l’adresse électronique de votre compte : vous recevrez un lien pour choisir un nouveau mot de
                passe.
            </p>

            <form noValidate onSubmit={form.onSubmit(handleSubmit)}>
                {errorMessage ? (
                    <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-3w" role="alert">
                        <p>{errorMessage}</p>
                    </div>
                ) : null}

                <Input
                    label="Adresse électronique"
                    hint="Format attendu : nom@domaine.fr"
                    type="email"
                    name="email"
                    autoComplete="email"
                    spellCheck={false}
                    aria-required
                    value={form.values.email}
                    onChange={(event) => form.setFieldValue('email', event.currentTarget.value)}
                    error={toFieldError(form.errors.email)}
                />
                <ul className="fr-btns-group">
                    <li>
                        <button className="fr-btn fr-mt-2v" type="submit" disabled={mutation.isPending}>
                            {mutation.isPending ? 'Envoi…' : 'Recevoir le lien'}
                        </button>
                    </li>
                </ul>
            </form>

            <BackToLogin />
        </LayoutAuth>
    );
};

export default Component;
