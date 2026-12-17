import React, { useState } from 'react';

import { authEndpoints, proConnectSettingsEndpoints } from '@/api/endpoints';
import AdminFormError from '@/components/admin/AdminFormError';
import Alert from '@/components/dsfr/Alert';
import Loader from '@/components/dsfr/Loader';
import Modal from '@/components/dsfr/Modal';
import RadioGroup from '@/components/dsfr/RadioGroup';
import { notify } from '@/components/dsfr/Toaster/notify';
import { ProConnectSettings } from '@/models/proconnect';
import api, { ApiError } from '@/utils/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import classes from './index.module.scss';

type Scope = 'SUPER_ADMINS' | 'ALL_USERS';

const FIELD_NAMES = ['requiredForAllUsers'];

const saveSettings = (requiredForAllUsers: boolean) =>
    api<ProConnectSettings>(proConnectSettingsEndpoints.detail, { method: 'PUT', body: { requiredForAllUsers } });

interface FormProps {
    settings: ProConnectSettings;
    onClose: () => void;
}

const BUTTONS_GROUP_CLASS = 'fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg';

const Form: React.FC<FormProps> = ({ settings, onClose }) => {
    const queryClient = useQueryClient();
    const stored: Scope = settings.requiredForAllUsers ? 'ALL_USERS' : 'SUPER_ADMINS';
    const [scope, setScope] = useState<Scope>(stored);
    const [confirming, setConfirming] = useState(false);
    const [error, setError] = useState<ApiError>();

    const mutation = useMutation({
        mutationFn: saveSettings,
        onSuccess: (saved) => {
            queryClient.setQueryData([proConnectSettingsEndpoints.detail], saved);
            queryClient.invalidateQueries({ queryKey: [authEndpoints.proConnect] });
            notify({
                type: 'success',
                title: 'Connexion ProConnect enregistrée',
                message: saved.requiredForAllUsers
                    ? 'ProConnect est désormais exigé de tous les utilisateurs.'
                    : 'ProConnect n’est plus exigé que des super-administrateurs.',
            });
            onClose();
        },
        onError: (mutationError) => {
            setConfirming(false);
            if (mutationError instanceof ApiError) {
                setError(mutationError);
            }
        },
    });

    const save = () => mutation.mutate(scope === 'ALL_USERS');

    if (confirming) {
        return (
            <>
                <Alert type="warning" title="Exiger ProConnect de tous les utilisateurs ?" titleAs="p">
                    <p className="fr-text--sm fr-mb-1w">Dès l’enregistrement :</p>
                    <ul className="fr-text--sm fr-mb-0">
                        <li>
                            les sessions ouvertes avec un mot de passe sont fermées : chacun devra se reconnecter avec
                            ProConnect ;
                        </li>
                        <li>le mot de passe n’est plus accepté, et « Mot de passe oublié » n’envoie plus de lien ;</li>
                        <li>
                            un utilisateur dont le compte AIGLE n’a pas la même adresse électronique que son compte
                            ProConnect ne peut plus se connecter, jusqu’à ce que son adresse soit corrigée dans
                            Utilisateurs.
                        </li>
                    </ul>
                </Alert>
                <p className="fr-text--sm fr-mt-2w">
                    Les sessions déjà ouvertes avec ProConnect continuent. Revenir à « Super-administrateurs seulement »
                    rend le mot de passe aux autres utilisateurs.
                </p>
                <ul className={`${BUTTONS_GROUP_CLASS} ${classes.actions}`}>
                    <li>
                        <button
                            type="button"
                            className="fr-btn"
                            disabled={mutation.isPending}
                            aria-busy={mutation.isPending || undefined}
                            onClick={save}
                        >
                            {mutation.isPending ? 'Enregistrement…' : 'Exiger ProConnect de tous'}
                        </button>
                    </li>
                    <li>
                        <button
                            type="button"
                            className="fr-btn fr-btn--secondary"
                            disabled={mutation.isPending}
                            onClick={() => setConfirming(false)}
                        >
                            Retour
                        </button>
                    </li>
                </ul>
            </>
        );
    }

    return (
        <>
            {!settings.enabled ? (
                <Alert
                    type="error"
                    title="ProConnect n’est pas configuré sur ce serveur"
                    titleAs="p"
                    className="fr-mb-3w"
                >
                    <p>
                        Personne n’est tenu de passer par ProConnect : tous les utilisateurs se connectent avec leur mot
                        de passe, super-administrateurs compris ({settings.configurationProblem}).
                    </p>
                </Alert>
            ) : null}

            {error ? <AdminFormError error={error} fieldNames={FIELD_NAMES} /> : null}

            <RadioGroup<Scope>
                legend="ProConnect est exigé de"
                value={scope}
                onChange={setScope}
                options={[
                    {
                        value: 'SUPER_ADMINS',
                        label: 'Super-administrateurs seulement',
                        hint: `Les super-administrateurs (${settings.superAdminEmailsCount} adresses déclarées sur le serveur) se connectent avec ProConnect. Les autres utilisateurs ont le choix entre ProConnect et leur mot de passe.`,
                    },
                    {
                        value: 'ALL_USERS',
                        disabled: !settings.enabled,
                        label: 'Tous les utilisateurs',
                        hint: 'Chacun se connecte avec ProConnect, par l’adresse électronique de son compte AIGLE. Le mot de passe n’est plus accepté.',
                    },
                ]}
            />

            {settings.updatedAt ? (
                <p className={`fr-text--sm fr-mt-2w fr-mb-0 ${classes.mention}`}>
                    Dernière modification le {format(new Date(settings.updatedAt), "dd/MM/yyyy 'à' HH:mm")}.
                </p>
            ) : null}

            <ul className={`${BUTTONS_GROUP_CLASS} fr-btns-group--icon-left ${classes.actions}`}>
                <li>
                    <button
                        type="button"
                        className="fr-btn fr-btn--icon-left fr-icon-save-line"
                        disabled={scope === stored || mutation.isPending}
                        aria-busy={mutation.isPending || undefined}
                        onClick={() => (scope === 'ALL_USERS' ? setConfirming(true) : save())}
                    >
                        {mutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
                    </button>
                </li>
                <li>
                    <button type="button" className="fr-btn fr-btn--secondary" onClick={onClose}>
                        Annuler
                    </button>
                </li>
            </ul>
        </>
    );
};

const Content: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { data, isLoading, error } = useQuery({
        queryKey: [proConnectSettingsEndpoints.detail],
        queryFn: ({ signal }) => api<ProConnectSettings>(proConnectSettingsEndpoints.detail, { signal }),
    });

    if (isLoading) {
        return <Loader block />;
    }

    if (error || !data) {
        return (
            <Alert type="error" title="Le réglage n’a pas pu être chargé" titleAs="p" role="alert">
                {error?.message ?? 'Réglage introuvable'}
            </Alert>
        );
    }

    return <Form settings={data} onClose={onClose} />;
};

interface ComponentProps {
    opened: boolean;
    onClose: () => void;
}

// The content is mounted only while the modal is open, as with the Mantine modal: the settings are read on
// opening and the choice starts from them again on each opening.
const Component: React.FC<ComponentProps> = ({ opened, onClose }) => (
    <Modal
        opened={opened}
        onClose={onClose}
        title="Connexion ProConnect"
        colClassName="fr-col-12 fr-col-md-10 fr-col-lg-8"
    >
        {opened ? <Content onClose={onClose} /> : null}
    </Modal>
);

export default Component;
