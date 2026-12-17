import React, { useState } from 'react';

import { siteModalEndpoints, userGroupEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdmin from '@/components/admin/LayoutAdmin';
import RichTextField from '@/components/admin/RichTextField';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import Checkbox from '@/components/dsfr/Checkbox';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import MultiSelect from '@/components/dsfr/MultiSelect';
import RadioGroup from '@/components/dsfr/RadioGroup';
import ToggleSwitch from '@/components/dsfr/ToggleSwitch';
import { SiteModalDialog } from '@/components/SiteModal';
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
import { isNotEmpty, useForm, UseFormReturnType } from '@mantine/form';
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
    // a new expiry is today at the earliest; an expiry already saved may stay in the past
    const minExpiresOn = modal?.expiresOn ? undefined : format(new Date(), 'yyyy-MM-dd');
    const userGroupsNames = new Map([
        ...(modal?.userGroups ?? []).map(({ uuid, name }): [string, string] => [uuid, name]),
        ...userGroups.map(({ uuid, name }): [string, string] => [uuid, name]),
    ]);

    return (
        <form onSubmit={form.onSubmit((values) => mutation.mutate(values))} noValidate>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-1w">Modale d’information</h1>
            <p className="fr-text--sm fr-hint-text fr-mb-4w">
                Une fenêtre affichée par-dessus AIGLE juste après la connexion, ou à l’ouverture de l’application pour
                un utilisateur déjà connecté. Chaque utilisateur ne la voit qu’une fois : une fois fermée, elle ne lui
                est plus affichée dans ce navigateur.
                {modal
                    ? ` Dernière modification le ${format(new Date(modal.updatedAt), "dd/MM/yyyy 'à' HH:mm")}.`
                    : null}
            </p>

            {mutation.isError ? <AdminFormError error={mutation.error} fieldNames={FIELD_NAMES} /> : null}

            <ToggleSwitch
                className="fr-mb-3w"
                label="Activer la modale"
                hint="Désactivée, elle reste enregistrée ici et peut être réactivée à tout moment"
                checked={values.visible}
                onChange={(checked) => form.setFieldValue('visible', checked)}
            />

            <RadioGroup<SiteModalAudience>
                legend="À qui l’afficher"
                value={values.audience}
                options={SITE_MODAL_AUDIENCES.map((value) => ({ value, label: SITE_MODAL_AUDIENCE_LABELS[value] }))}
                onChange={(value) => form.setFieldValue('audience', value)}
            />

            {values.audience === 'USER_GROUPS' ? (
                <MultiSelect
                    withAsterisk
                    label="Groupes"
                    placeholder="Rechercher un groupe"
                    emptyText="Aucun groupe trouvé"
                    options={userGroups.map(({ uuid, name }) => ({ value: uuid, label: name }))}
                    value={values.userGroupUuids}
                    onChange={(value) => form.setFieldValue('userGroupUuids', value)}
                    error={form.errors.userGroupUuids}
                />
            ) : null}

            <div className={classes.expiry}>
                <Input
                    className={classes['expiry-input']}
                    label="Date d’expiration"
                    hint="À partir de ce jour (minuit, heure de Paris), la modale n’est plus affichée. Sans date, elle l’est tant qu’elle est activée."
                    type="date"
                    min={minExpiresOn}
                    value={expiresOn ?? ''}
                    // local midnight: `new Date("YYYY-MM-DD")` would be UTC midnight, the day before in UTC- zones
                    onChange={(event) => {
                        const value = event.currentTarget.value;
                        // a day before the minimum is refused, as the former date picker did
                        if (value && minExpiresOn && value < minExpiresOn) {
                            return;
                        }
                        form.setFieldValue('expiresOn', value ? parse(value, 'yyyy-MM-dd', new Date()) : null);
                    }}
                    error={form.errors.expiresOn}
                />
                {values.expiresOn ? (
                    <button
                        type="button"
                        className={`fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-btn--icon-left fr-icon-close-line ${classes['expiry-clear']}`}
                        onClick={() => form.setFieldValue('expiresOn', null)}
                    >
                        Retirer la date
                    </button>
                ) : null}
            </div>
            {expired && values.visible ? (
                <Alert type="warning" small className="fr-mb-3w">
                    {expiresOn === modal?.expiresOn
                        ? `La modale a expiré le ${formatDateOnly(expiresOn, 'dd/MM/yyyy')} : elle n’est plus affichée. Choisissez une date à venir ou retirez-la pour l’afficher à nouveau.`
                        : 'Cette date est passée : la modale ne sera affichée à personne.'}
                </Alert>
            ) : null}

            <Input
                withAsterisk
                label="Titre"
                placeholder="Découvrez le plan de contrôle"
                maxLength={255}
                {...form.getInputProps('title')}
            />

            <RichTextField
                label="Texte"
                initialContent={form.getInitialValues().body}
                onChange={(html) => form.setFieldValue('body', html)}
                error={form.errors.body}
            />

            <h2 className="fr-h5 fr-mt-5w fr-mb-1w">Boutons</h2>
            <p className="fr-text--sm fr-hint-text fr-mb-3w">
                Des boutons en bas de la modale ({MAX_LINKS} au plus), qui la ferment. Le premier est mis en avant. Un
                lien vers une page d’AIGLE commence par / (ex : /control-plan) et s’ouvre dans l’onglet ; un lien
                externe (https://…) s’ouvre dans un nouvel onglet.
            </p>
            {links.map((_, index) => (
                <fieldset key={index} className={classes.link}>
                    <legend className="fr-sr-only">Bouton {index + 1}</legend>
                    <Input
                        className={classes['link-label']}
                        withAsterisk
                        label="Libellé"
                        placeholder="Créer mon plan de contrôle"
                        maxLength={100}
                        {...form.getInputProps(`links.${index}.label`)}
                    />
                    <Input
                        className={classes['link-url']}
                        withAsterisk
                        label="Lien"
                        placeholder="/control-plan ou https://…"
                        {...form.getInputProps(`links.${index}.url`)}
                    />
                    <button
                        type="button"
                        className={`fr-btn fr-btn--tertiary-no-outline fr-icon-delete-line ${classes['link-remove']}`}
                        title={`Retirer le bouton ${index + 1}`}
                        onClick={() => form.removeListItem('links', index)}
                    >
                        Retirer le bouton {index + 1}
                    </button>
                </fieldset>
            ))}
            {typeof form.errors.links === 'string' ? (
                <p className="fr-message fr-message--error">{form.errors.links}</p>
            ) : null}
            <button
                type="button"
                className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-add-line"
                disabled={links.length >= MAX_LINKS}
                onClick={() => form.insertListItem('links', { label: '', url: '' })}
            >
                Ajouter un bouton
            </button>

            <h2 className="fr-h5 fr-mt-5w fr-mb-1w">Publication</h2>
            <p className="fr-text--sm">{describeStatus(values, expired, userGroupsNames)}</p>
            {modal ? (
                <Checkbox
                    label="Afficher à nouveau à ceux qui l’ont déjà vue"
                    hint="À cocher pour un nouveau message : sans cela, une modification (une coquille corrigée…) n’est montrée qu’à ceux qui n’ont pas encore vu la modale."
                    checked={values.showAgain}
                    onChange={(checked) => form.setFieldValue('showAgain', checked)}
                />
            ) : null}

            <AdminFormActions>
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-eye-line"
                    onClick={() => setPreviewOpened(true)}
                >
                    Prévisualiser
                </button>
                <button
                    type="submit"
                    className="fr-btn fr-btn--icon-left fr-icon-save-line"
                    disabled={mutation.isPending}
                    aria-busy={mutation.isPending || undefined}
                >
                    {mutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
                </button>
            </AdminFormActions>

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
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="La modale n’a pas pu être chargée" role="alert">
                {error.message}
            </Alert>
        );
    }

    return <Form modal={modal ?? null} userGroups={userGroups ?? []} />;
};

const Component: React.FC = () => (
    <LayoutAdmin title="Modale d’information">
        <div className={classes.page}>
            <ComponentInner />
        </div>
    </LayoutAdmin>
);

export default Component;
