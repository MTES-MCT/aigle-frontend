import React, { useState } from 'react';

import { siteModalEndpoints, userGroupEndpoints } from '@/api/endpoints';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdmin from '@/components/admin/LayoutAdmin';
import RichTextField from '@/components/admin/RichTextField';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import { SiteModalDialog } from '@/components/SiteModal';
import ErrorCard from '@/components/ui/ErrorCard';
import Loader from '@/components/ui/Loader';
import {
    isAppPath,
    SITE_MODAL_AUDIENCE_LABELS,
    SITE_MODAL_AUDIENCES,
    SiteModal,
    SiteModalAudience,
    SiteModalInput,
    SiteModalLink,
} from '@/models/site-modal';
import { UserGroup } from '@/models/user-group';
import api, { ApiError } from '@/utils/api';
import { flattenApiErrors } from '@/utils/form-errors';
import { formatDateOnly } from '@/utils/format';
import {
    ActionIcon,
    Alert,
    Button,
    Checkbox,
    Group,
    MultiSelect,
    Radio,
    Stack,
    Switch,
    Text,
    TextInput,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { isNotEmpty, useForm, UseFormReturnType } from '@mantine/form';
import { IconAlertTriangle, IconDeviceFloppy, IconEye, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parse } from 'date-fns';
import classes from './index.module.scss';

// as the API (core/serializers/site_modal.py)
const MAX_LINKS = 3;
const FIELD_NAMES = [
    'title',
    'body',
    'visible',
    'audience',
    'userGroupUuids',
    'expiresOn',
    'links',
    'showAgain',
] as const;

interface FormValues {
    title: string;
    body: string;
    visible: boolean;
    audience: SiteModalAudience;
    userGroupUuids: string[];
    expiresOn: Date | null;
    links: SiteModalLink[];
    showAgain: boolean;
}

const EMPTY_FORM_VALUES: FormValues = {
    title: '',
    body: '',
    visible: false,
    audience: 'ALL',
    userGroupUuids: [],
    expiresOn: null,
    links: [],
    showAgain: false,
};

const modalToFormValues = ({
    title,
    body,
    visible,
    audience,
    userGroups,
    expiresOn,
    links,
}: SiteModal): FormValues => ({
    title,
    body,
    visible,
    audience,
    userGroupUuids: userGroups.map(({ uuid }) => uuid),
    expiresOn: expiresOn ? parse(expiresOn, 'yyyy-MM-dd', new Date()) : null,
    links: links.map(({ label, url }) => ({ label, url })),
    showAgain: false,
});

const formValuesToInput = ({ expiresOn, audience, userGroupUuids, ...values }: FormValues): SiteModalInput => ({
    ...values,
    audience,
    userGroupUuids: audience === 'USER_GROUPS' ? userGroupUuids : [],
    expiresOn: expiresOn ? format(expiresOn, 'yyyy-MM-dd') : null,
});

// The expiry is a Paris date, as the API reads it.
const getParisToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

const validateUrl = (value: string) => {
    if (!value) {
        return 'Le lien est requis';
    }

    if (isAppPath(value)) {
        return null;
    }

    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol)
            ? null
            : 'Le lien doit commencer par https:// ou par / pour une page d’AIGLE';
    } catch {
        return "Le format du lien est invalide (ex : 'https://…' ou '/control-plan')";
    }
};

const describeStatus = (values: FormValues, expired: boolean, userGroupsNames: Map<string, string>): string => {
    if (!values.visible) {
        return 'La modale est désactivée : elle ne sera affichée à personne.';
    }

    if (expired) {
        return 'La date d’expiration est passée : la modale ne sera affichée à personne.';
    }

    const audience =
        values.audience === 'ALL'
            ? 'à chaque utilisateur'
            : `à chaque membre des groupes ${values.userGroupUuids.map((uuid) => `« ${userGroupsNames.get(uuid) ?? '?'} »`).join(', ')}`;
    const until = values.expiresOn ? `, jusqu’au ${format(values.expiresOn, 'dd/MM/yyyy')} exclu` : '';

    return `Une fois enregistrée, la modale sera affichée une fois ${audience} à sa prochaine ouverture d’AIGLE${until}.`;
};

interface FormProps {
    modal: SiteModal | null;
    userGroups: UserGroup[];
}

const Form: React.FC<FormProps> = ({ modal, userGroups }) => {
    const queryClient = useQueryClient();
    const [previewOpened, setPreviewOpened] = useState(false);

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues: modal ? modalToFormValues(modal) : EMPTY_FORM_VALUES,
        validate: {
            title: isNotEmpty('Le titre est requis'),
            userGroupUuids: (value, values) =>
                values.audience === 'USER_GROUPS' && !value.length ? 'Choisissez au moins un groupe' : null,
            links: {
                label: isNotEmpty('Le libellé du bouton est requis'),
                url: validateUrl,
            },
        },
    });

    const mutation = useMutation<SiteModal, ApiError, FormValues>({
        mutationFn: (values) =>
            api<SiteModal>(siteModalEndpoints.detail, { method: 'PUT', body: formValuesToInput(values) }),
        onSuccess: (saved) => {
            form.setInitialValues(modalToFormValues(saved));
            form.resetDirty(modalToFormValues(saved));
            form.setFieldValue('showAgain', false);
            queryClient.setQueryData([siteModalEndpoints.detail], saved);
        },
        onError: (error) => {
            if (error.body && typeof error.body === 'object') {
                form.setErrors(flattenApiErrors(error.body));
            }
        },
    });

    const { values } = form;
    const { links } = values;
    const expiresOn = values.expiresOn ? format(values.expiresOn, 'yyyy-MM-dd') : null;
    const expired = !!expiresOn && expiresOn <= getParisToday();
    const userGroupsNames = new Map([
        ...(modal?.userGroups ?? []).map(({ uuid, name }): [string, string] => [uuid, name]),
        ...userGroups.map(({ uuid, name }): [string, string] => [uuid, name]),
    ]);

    return (
        <form onSubmit={form.onSubmit((values) => mutation.mutate(values))}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1>Modale d’information</h1>
            <Text size="sm" c="dimmed">
                Une fenêtre affichée par-dessus AIGLE juste après la connexion, ou à l’ouverture de l’application pour
                un utilisateur déjà connecté. Chaque utilisateur ne la voit qu’une fois : une fois fermée, elle ne lui
                est plus affichée dans ce navigateur.
                {modal
                    ? ` Dernière modification le ${format(new Date(modal.updatedAt), "dd/MM/yyyy 'à' HH:mm")}.`
                    : null}
            </Text>

            {mutation.isError ? <AdminFormError error={mutation.error} fieldNames={FIELD_NAMES} /> : null}

            <Switch
                mt="lg"
                size="md"
                label="Activer la modale"
                description="Désactivée, elle reste enregistrée ici et peut être réactivée à tout moment"
                key={form.key('visible')}
                {...form.getInputProps('visible', { type: 'checkbox' })}
            />

            <Radio.Group
                mt="md"
                label="À qui l’afficher"
                value={values.audience}
                onChange={(value) => form.setFieldValue('audience', value as SiteModalAudience)}
                error={form.errors.audience}
            >
                <Stack mt="xs" gap="xs">
                    {SITE_MODAL_AUDIENCES.map((value) => (
                        <Radio key={value} value={value} label={SITE_MODAL_AUDIENCE_LABELS[value]} />
                    ))}
                </Stack>
            </Radio.Group>

            {values.audience === 'USER_GROUPS' ? (
                <MultiSelect
                    mt="sm"
                    withAsterisk
                    label="Groupes"
                    placeholder="Rechercher un groupe"
                    searchable
                    clearable
                    nothingFoundMessage="Aucun groupe trouvé"
                    data={userGroups.map(({ uuid, name }) => ({ value: uuid, label: name }))}
                    key={form.key('userGroupUuids')}
                    {...form.getInputProps('userGroupUuids')}
                />
            ) : null}

            <DateInput
                mt="md"
                classNames={{ wrapper: classes['expiry-input'] }}
                label="Date d’expiration"
                description="À partir de ce jour (minuit, heure de Paris), la modale n’est plus affichée. Sans date, elle l’est tant qu’elle est activée."
                clearable
                minDate={modal?.expiresOn ? undefined : new Date()}
                dateParser={(value: string) => parse(value, 'dd/MM/yyyy', new Date())}
                valueFormat="DD/MM/YYYY"
                placeholder="31/01/2027"
                key={form.key('expiresOn')}
                {...form.getInputProps('expiresOn')}
            />
            {expired && values.visible ? (
                <Alert mt="xs" color="orange" icon={<IconAlertTriangle size={18} />}>
                    {expiresOn === modal?.expiresOn
                        ? `La modale a expiré le ${formatDateOnly(expiresOn, 'dd/MM/yyyy')} : elle n’est plus affichée. Choisissez une date à venir ou retirez-la pour l’afficher à nouveau.`
                        : 'Cette date est passée : la modale ne sera affichée à personne.'}
                </Alert>
            ) : null}

            <TextInput
                mt="md"
                withAsterisk
                label="Titre"
                placeholder="Découvrez le plan de contrôle"
                maxLength={255}
                key={form.key('title')}
                {...form.getInputProps('title')}
            />

            <RichTextField
                label="Texte"
                initialContent={form.getInitialValues().body}
                onChange={(html) => form.setFieldValue('body', html)}
                error={form.errors.body}
            />

            <h2 className="form-sub-title">Boutons</h2>
            <Text size="sm" c="dimmed">
                Des boutons en bas de la modale ({MAX_LINKS} au plus), qui la ferment. Le premier est mis en avant. Un
                lien vers une page d’AIGLE commence par / (ex : /control-plan) et s’ouvre dans l’onglet ; un lien
                externe (https://…) s’ouvre dans un nouvel onglet.
            </Text>
            {links.map((_, index) => (
                <Group key={form.key(`links.${index}`)} mt="md" align="flex-start" wrap="nowrap">
                    <TextInput
                        className={classes['link-label']}
                        withAsterisk
                        label="Libellé"
                        placeholder="Créer mon plan de contrôle"
                        maxLength={100}
                        key={form.key(`links.${index}.label`)}
                        {...form.getInputProps(`links.${index}.label`)}
                    />
                    <TextInput
                        className={classes['link-url']}
                        withAsterisk
                        label="Lien"
                        placeholder="/control-plan ou https://…"
                        key={form.key(`links.${index}.url`)}
                        {...form.getInputProps(`links.${index}.url`)}
                    />
                    <ActionIcon
                        className={classes['link-remove']}
                        variant="subtle"
                        color="red"
                        size="lg"
                        aria-label={`Retirer le bouton ${index + 1}`}
                        title="Retirer le bouton"
                        onClick={() => form.removeListItem('links', index)}
                    >
                        <IconTrash size={18} />
                    </ActionIcon>
                </Group>
            ))}
            {typeof form.errors.links === 'string' ? (
                <Text size="sm" c="red" mt="xs">
                    {form.errors.links}
                </Text>
            ) : null}
            <Button
                mt="md"
                variant="outline"
                leftSection={<IconPlus size={18} />}
                disabled={links.length >= MAX_LINKS}
                onClick={() => form.insertListItem('links', { label: '', url: '' })}
            >
                Ajouter un bouton
            </Button>

            <h2 className="form-sub-title">Publication</h2>
            <Text size="sm">{describeStatus(values, expired, userGroupsNames)}</Text>
            {modal ? (
                <Checkbox
                    mt="md"
                    label="Afficher à nouveau à ceux qui l’ont déjà vue"
                    description="À cocher pour un nouveau message : sans cela, une modification (une coquille corrigée…) n’est montrée qu’à ceux qui n’ont pas encore vu la modale."
                    key={form.key('showAgain')}
                    {...form.getInputProps('showAgain', { type: 'checkbox' })}
                />
            ) : null}

            <div className="form-actions">
                <Button variant="outline" leftSection={<IconEye />} onClick={() => setPreviewOpened(true)}>
                    Prévisualiser
                </Button>
                <Button
                    type="submit"
                    disabled={mutation.isPending}
                    loading={mutation.isPending}
                    leftSection={<IconDeviceFloppy />}
                >
                    Enregistrer
                </Button>
            </div>

            <SiteModalDialog
                preview
                opened={previewOpened}
                onClose={() => setPreviewOpened(false)}
                modal={{
                    title: values.title || 'Titre de la modale',
                    body: values.body,
                    links: links.filter(({ label }) => label),
                }}
            />
        </form>
    );
};

const ComponentInner: React.FC = () => {
    const {
        data: modal,
        isLoading,
        error,
    } = useQuery({
        queryKey: [siteModalEndpoints.detail],
        // 204 while none was ever saved
        queryFn: async ({ signal }) =>
            (await api<SiteModal | undefined>(siteModalEndpoints.detail, { signal })) ?? null,
    });
    const { data: userGroups, isLoading: userGroupsIsLoading } = useQuery({
        queryKey: [userGroupEndpoints.list],
        queryFn: ({ signal }) => api<UserGroup[]>(userGroupEndpoints.list, { signal }),
    });

    if (isLoading || userGroupsIsLoading) {
        return <Loader />;
    }

    if (error) {
        return <ErrorCard>{error.message}</ErrorCard>;
    }

    return <Form modal={modal ?? null} userGroups={userGroups ?? []} />;
};

const Component: React.FC = () => (
    <LayoutAdmin title="Modale d’information">
        <ComponentInner />
    </LayoutAdmin>
);

export default Component;
