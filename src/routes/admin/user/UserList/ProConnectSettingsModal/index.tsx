import React, { useState } from 'react';

import { authEndpoints, proConnectSettingsEndpoints } from '@/api/endpoints';
import AdminFormError from '@/components/admin/AdminFormError';
import ErrorCard from '@/components/ui/ErrorCard';
import Loader from '@/components/ui/Loader';
import { ProConnectSettings } from '@/models/proconnect';
import api, { ApiError } from '@/utils/api';
import { Alert, Button, Group, Modal, Radio, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertTriangle, IconDeviceFloppy } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';

type Scope = 'SUPER_ADMINS' | 'ALL_USERS';

const FIELD_NAMES = ['requiredForAllUsers'];

const saveSettings = (requiredForAllUsers: boolean) =>
    api<ProConnectSettings>(proConnectSettingsEndpoints.detail, { method: 'PUT', body: { requiredForAllUsers } });

interface FormProps {
    settings: ProConnectSettings;
    onClose: () => void;
}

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
            notifications.show({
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
                <Text size="sm" fw={700}>
                    Exiger ProConnect de tous les utilisateurs ? Dès l’enregistrement :
                </Text>
                <ul className="fr-text--sm fr-mt-1w fr-mb-0">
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
                <Text size="sm" mt="md">
                    Les sessions déjà ouvertes avec ProConnect continuent. Revenir à « Super-administrateurs seulement »
                    rend le mot de passe aux autres utilisateurs.
                </Text>
                <Group justify="flex-end" mt="lg">
                    <Button variant="default" disabled={mutation.isPending} onClick={() => setConfirming(false)}>
                        Retour
                    </Button>
                    <Button color="red" loading={mutation.isPending} onClick={save}>
                        Exiger ProConnect de tous
                    </Button>
                </Group>
            </>
        );
    }

    return (
        <>
            {!settings.enabled ? (
                <Alert color="red" icon={<IconAlertTriangle />} title="ProConnect n’est pas configuré sur ce serveur">
                    Personne n’est tenu de passer par ProConnect : tous les utilisateurs se connectent avec leur mot de
                    passe, super-administrateurs compris ({settings.configurationProblem}).
                </Alert>
            ) : null}

            {error ? <AdminFormError error={error} fieldNames={FIELD_NAMES} /> : null}

            <Radio.Group
                mt={settings.enabled ? undefined : 'md'}
                label="ProConnect est exigé de"
                value={scope}
                onChange={(value) => setScope(value as Scope)}
            >
                <Stack mt="sm" gap="md">
                    <Radio
                        value="SUPER_ADMINS"
                        label="Super-administrateurs seulement"
                        description={`Les super-administrateurs (${settings.superAdminEmailsCount} adresses déclarées sur le serveur) se connectent avec ProConnect. Les autres utilisateurs ont le choix entre ProConnect et leur mot de passe.`}
                    />
                    <Radio
                        value="ALL_USERS"
                        disabled={!settings.enabled}
                        label="Tous les utilisateurs"
                        description="Chacun se connecte avec ProConnect, par l’adresse électronique de son compte AIGLE. Le mot de passe n’est plus accepté."
                    />
                </Stack>
            </Radio.Group>

            {settings.updatedAt ? (
                <Text size="sm" c="dimmed" mt="md">
                    Dernière modification le {format(new Date(settings.updatedAt), "dd/MM/yyyy 'à' HH:mm")}.
                </Text>
            ) : null}

            <Group justify="flex-end" mt="lg">
                <Button variant="default" onClick={onClose}>
                    Annuler
                </Button>
                <Button
                    disabled={scope === stored || mutation.isPending}
                    loading={mutation.isPending}
                    leftSection={<IconDeviceFloppy />}
                    onClick={() => (scope === 'ALL_USERS' ? setConfirming(true) : save())}
                >
                    Enregistrer
                </Button>
            </Group>
        </>
    );
};

const Content: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { data, isLoading, error } = useQuery({
        queryKey: [proConnectSettingsEndpoints.detail],
        queryFn: ({ signal }) => api<ProConnectSettings>(proConnectSettingsEndpoints.detail, { signal }),
    });

    if (isLoading) {
        return <Loader />;
    }

    if (error || !data) {
        return <ErrorCard>{error?.message ?? 'Réglage introuvable'}</ErrorCard>;
    }

    return <Form settings={data} onClose={onClose} />;
};

interface ComponentProps {
    opened: boolean;
    onClose: () => void;
}

const Component: React.FC<ComponentProps> = ({ opened, onClose }) => (
    <Modal opened={opened} onClose={onClose} title="Connexion ProConnect" size="lg">
        <Content onClose={onClose} />
    </Modal>
);

export default Component;
