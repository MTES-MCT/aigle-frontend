import { useForm, UseFormReturnType } from '@mantine/form';
import React, { useState } from 'react';

import { authEndpoints } from '@/api/endpoints';
import LayoutAuth from '@/components/auth/LayoutAuth';
import ProConnectOnly from '@/components/auth/ProConnectOnly';
import PasswordInput from '@/components/dsfr/PasswordInput';
import { getLoginMode, useProConnectStatus } from '@/hooks/useProConnectStatus';
import { AUTH_ERROR_MESSAGES, AUTH_ERROR_TRACKING_NAMES, getAuthErrorCause, toFieldError } from '@/routes/auth/errors';
import { isProConnectRequiredError } from '@/routes/auth/proconnect-errors';
import api, { ApiError } from '@/utils/api';
import { PASSWORD_MIN_LENGTH } from '@/utils/constants';
import { trackEvent } from '@/utils/matomo';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { useMutation, UseMutationResult } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

const HEADING = 'Nouveau mot de passe';

const Success: React.FC = () => (
    <LayoutAuth title={HEADING} heading={HEADING}>
        <div className="fr-alert fr-alert--success fr-mb-4w" role="status">
            <h2 className="fr-alert__title">Mot de passe modifié</h2>
            <p>Vous pouvez désormais vous connecter avec votre nouveau mot de passe.</p>
        </div>
        <Link className="fr-btn" to="/login">
            Se connecter
        </Link>
    </LayoutAuth>
);

interface FormValues {
    newPassword: string;
    newPasswordConfirm: string;
}

const resetPasswordConfirm = async (form: FormValues, uid: string, token: string) => {
    await api(authEndpoints.resetPasswordConfirm, {
        method: 'POST',
        body: {
            newPassword: form.newPassword,
            uid,
            token,
        },
    });
};

const trackResetConfirmed = (name: string) =>
    trackEvent(TRACKING_CATEGORIES.account, 'Nouveau mot de passe soumis', name);

// The password validators answer on newPassword; anything else rejected is the uid or the token.
const isPasswordRejected = (error: unknown) =>
    error instanceof ApiError && !!error.body && typeof error.body === 'object' && 'newPassword' in error.body;

type ResetConfirmError = { kind: 'link' } | { kind: 'password' } | { kind: 'other'; message: string };

const Component: React.FC = () => {
    const [error, setError] = useState<ResetConfirmError>();
    const { data: proConnectStatus } = useProConnectStatus();
    const [proConnectRequiredByApi, setProConnectRequiredByApi] = useState(false);
    const { uid, token } = useParams<{ uid: string; token: string }>();

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues: {
            newPassword: '',
            newPasswordConfirm: '',
        },

        validate: {
            newPassword: (value) => {
                if (value.length < PASSWORD_MIN_LENGTH) {
                    return `Le mot de passe doit faire minimum ${PASSWORD_MIN_LENGTH} caractères`;
                }

                return null;
            },
            newPasswordConfirm: (value, values) => {
                if (value === values.newPassword) {
                    return null;
                }

                return 'Les deux mots de passe doivent être identiques';
            },
        },
    });

    const mutation: UseMutationResult<void, Error, FormValues> = useMutation({
        mutationFn: (form) => resetPasswordConfirm(form, String(uid), String(token)),
        onSuccess: () => trackResetConfirmed('Accepté'),
        onError: (error) => {
            if (isProConnectRequiredError(error)) {
                setProConnectRequiredByApi(true);
                return;
            }

            const cause = getAuthErrorCause(error);

            if (cause !== 'rejected') {
                trackResetConfirmed(AUTH_ERROR_TRACKING_NAMES[cause]);
                setError({ kind: 'other', message: AUTH_ERROR_MESSAGES[cause] });
                return;
            }

            if (isPasswordRejected(error)) {
                trackResetConfirmed('Mot de passe refusé');
                setError({ kind: 'password' });
            } else {
                trackResetConfirmed('Lien invalide ou expiré');
                setError({ kind: 'link' });
            }

            if (error instanceof ApiError && error.body && typeof error.body === 'object') {
                form.setErrors(error.body as Record<string, string>);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    if (proConnectRequiredByApi || getLoginMode(proConnectStatus) === 'proconnect') {
        return <ProConnectOnly heading={HEADING} />;
    }

    if (mutation.status === 'success') {
        return <Success />;
    }

    return (
        <LayoutAuth title={HEADING} heading={HEADING}>
            <form noValidate onSubmit={form.onSubmit(handleSubmit)}>
                {error?.kind === 'link' ? (
                    <div className="fr-alert fr-alert--error fr-mb-3w" role="alert">
                        <h2 className="fr-alert__title">Lien invalide ou expiré</h2>
                        <p>
                            <Link className="fr-link fr-link--sm" to="/reset-password">
                                Demandez un nouveau lien
                            </Link>
                            . Si le problème persiste, contactez les administrateurs.
                        </p>
                    </div>
                ) : null}
                {error?.kind === 'password' ? (
                    <div className="fr-alert fr-alert--error fr-mb-3w" role="alert">
                        <h2 className="fr-alert__title">Mot de passe refusé</h2>
                        <p>Choisissez-en un autre : la raison du refus est indiquée sous le champ.</p>
                    </div>
                ) : null}
                {error?.kind === 'other' ? (
                    <div className="fr-alert fr-alert--error fr-mb-3w" role="alert">
                        <h2 className="fr-alert__title">Le mot de passe n’a pas pu être changé</h2>
                        <p>{error.message}</p>
                    </div>
                ) : null}

                <p className="fr-text--sm fr-mb-2w">Tous les champs sont obligatoires.</p>

                <PasswordInput
                    className="fr-mb-3w"
                    label="Nouveau mot de passe"
                    hint={`${PASSWORD_MIN_LENGTH} caractères minimum`}
                    name="newPassword"
                    autoComplete="new-password"
                    aria-required
                    value={form.values.newPassword}
                    onChange={(event) => form.setFieldValue('newPassword', event.currentTarget.value)}
                    error={toFieldError(form.errors.newPassword)}
                />
                <PasswordInput
                    label="Confirmation du nouveau mot de passe"
                    name="newPasswordConfirm"
                    autoComplete="new-password"
                    aria-required
                    value={form.values.newPasswordConfirm}
                    onChange={(event) => form.setFieldValue('newPasswordConfirm', event.currentTarget.value)}
                    error={toFieldError(form.errors.newPasswordConfirm)}
                />
                <ul className="fr-btns-group fr-mt-4w">
                    <li>
                        <button className="fr-btn" type="submit" disabled={mutation.isPending}>
                            {mutation.isPending ? 'Enregistrement…' : 'Changer le mot de passe'}
                        </button>
                    </li>
                </ul>
            </form>
        </LayoutAuth>
    );
};

export default Component;
