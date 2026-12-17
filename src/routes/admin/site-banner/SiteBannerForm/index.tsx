import React from 'react';

import { siteBannerEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdmin from '@/components/admin/LayoutAdmin';
import RichTextField from '@/components/admin/RichTextField';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import RadioGroup from '@/components/dsfr/RadioGroup';
import SegmentedControl from '@/components/dsfr/SegmentedControl';
import ToggleSwitch from '@/components/dsfr/ToggleSwitch';
import { SiteBannerNotice } from '@/components/SiteBanner';
import { useSiteBanner } from '@/hooks/useSiteBanner';
import {
    SITE_BANNER_PLACEMENT_LABELS,
    SITE_BANNER_PLACEMENTS,
    SITE_BANNER_TYPE_LABELS,
    SITE_BANNER_TYPES,
    SiteBanner,
    SiteBannerInput,
    SiteBannerPlacement,
    SiteBannerType,
} from '@/models/site-banner';
import api, { ApiError } from '@/utils/api';
import { flattenApiErrors } from '@/utils/form-errors';
import { isNotEmpty, useForm, UseFormReturnType } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import classes from './index.module.scss';

// as the API (core/serializers/site_banner.py)
const MAX_LINKS = 4;
const FIELD_NAMES = ['title', 'body', 'bannerType', 'visible', 'placement', 'links'] as const;

const EMPTY_FORM_VALUES: SiteBannerInput = {
    title: '',
    body: '',
    bannerType: 'INFO',
    visible: false,
    placement: 'APP',
    links: [],
};

// how the preview reads where the banner will be
const PLACEMENT_PREVIEW: Record<SiteBannerPlacement, string> = {
    APP: 'en haut de toutes les pages de l’application',
    LOGIN: 'en haut de la page de connexion',
    APP_AND_LOGIN: 'en haut de la page de connexion et de toutes les pages de l’application',
};

const bannerToFormValues = ({ title, body, bannerType, visible, placement, links }: SiteBanner): SiteBannerInput => ({
    title,
    body,
    bannerType,
    visible,
    placement,
    links: links.map(({ label, url }) => ({ label, url })),
});

const validateUrl = (value: string) => {
    if (!value) {
        return 'Le lien est requis';
    }

    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) ? null : 'Le lien doit commencer par https://';
    } catch {
        return "Le format du lien est invalide (ex : 'https://…')";
    }
};

interface FormProps {
    banner: SiteBanner | null;
}

const Form: React.FC<FormProps> = ({ banner }) => {
    const queryClient = useQueryClient();

    const form: UseFormReturnType<SiteBannerInput> = useForm({
        initialValues: banner ? bannerToFormValues(banner) : EMPTY_FORM_VALUES,
        validate: {
            title: isNotEmpty('Le titre est requis'),
            links: {
                label: isNotEmpty('Le libellé du bouton est requis'),
                url: validateUrl,
            },
        },
    });

    const mutation = useMutation<SiteBanner, ApiError, SiteBannerInput>({
        mutationFn: (values) => api<SiteBanner>(siteBannerEndpoints.detail, { method: 'PUT', body: values }),
        onSuccess: (saved) => {
            form.setInitialValues(bannerToFormValues(saved));
            form.resetDirty(bannerToFormValues(saved));
            // the header shows the saved banner at once
            queryClient.setQueryData([siteBannerEndpoints.detail], saved);
            queryClient.invalidateQueries({ queryKey: [siteBannerEndpoints.login] });
        },
        onError: (error) => {
            if (error.body && typeof error.body === 'object') {
                form.setErrors(flattenApiErrors(error.body));
            }
        },
    });

    const { links } = form.values;

    return (
        <form onSubmit={form.onSubmit((values) => mutation.mutate(values))} noValidate>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-1w">Bandeau d’information</h1>
            <p className="fr-text--sm fr-hint-text fr-mb-4w">
                Un message affiché en haut de la page de connexion, de toutes les pages de l’application (pour tous les
                utilisateurs connectés), ou des deux, tant qu’il est affiché.
                {banner
                    ? ` Dernière modification le ${format(new Date(banner.updatedAt), "dd/MM/yyyy 'à' HH:mm")}.`
                    : null}
            </p>

            {mutation.isError ? <AdminFormError error={mutation.error} fieldNames={FIELD_NAMES} /> : null}

            <ToggleSwitch
                className="fr-mb-3w"
                label="Afficher le bandeau"
                hint="Masqué, il reste enregistré ici et peut être réaffiché à tout moment"
                checked={form.values.visible}
                onChange={(checked) => form.setFieldValue('visible', checked)}
            />

            <RadioGroup<SiteBannerPlacement>
                legend="Où l’afficher"
                value={form.values.placement}
                options={SITE_BANNER_PLACEMENTS.map((value) => ({
                    value,
                    label: SITE_BANNER_PLACEMENT_LABELS[value],
                }))}
                onChange={(value) => form.setFieldValue('placement', value)}
            />

            <SegmentedControl<SiteBannerType>
                className={classes['type-control']}
                legend={
                    <>
                        Type
                        <span className="fr-hint-text">Il fixe la couleur et l’icône du bandeau</span>
                    </>
                }
                value={form.values.bannerType}
                options={SITE_BANNER_TYPES.map((value) => ({ value, label: SITE_BANNER_TYPE_LABELS[value] }))}
                onChange={(value) => form.setFieldValue('bannerType', value)}
            />

            <Input
                withAsterisk
                label="Titre"
                placeholder="Passez à ProConnect avant le 3 décembre"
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
                Des liens affichés en boutons sous le texte, ouverts dans un nouvel onglet ({MAX_LINKS} au plus). Le
                premier est mis en avant.
            </p>
            {links.map((_, index) => (
                <fieldset key={index} className={classes.link}>
                    <legend className="fr-sr-only">Bouton {index + 1}</legend>
                    <Input
                        className={classes['link-label']}
                        withAsterisk
                        label="Libellé"
                        placeholder="Passer à ProConnect"
                        maxLength={100}
                        {...form.getInputProps(`links.${index}.label`)}
                    />
                    <Input
                        className={classes['link-url']}
                        withAsterisk
                        label="Lien"
                        placeholder="https://…"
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

            <h2 className="fr-h5 fr-mt-5w fr-mb-1w">Aperçu</h2>
            <p className="fr-text--sm fr-hint-text fr-mb-2w">
                {form.values.visible
                    ? `Le bandeau tel qu’il sera affiché ${PLACEMENT_PREVIEW[form.values.placement]} une fois enregistré.`
                    : 'Le bandeau est masqué : il ne sera affiché à personne.'}
            </p>
            <div className={classes.preview}>
                <SiteBannerNotice
                    banner={{ ...form.values, title: form.values.title || 'Titre du bandeau' }}
                    className={form.values.visible ? undefined : classes['preview-hidden']}
                />
            </div>

            <AdminFormActions>
                <button
                    type="submit"
                    className="fr-btn fr-btn--icon-left fr-icon-save-line"
                    disabled={mutation.isPending}
                    aria-busy={mutation.isPending || undefined}
                >
                    {mutation.isPending ? 'Enregistrement…' : 'Enregistrer'}
                </button>
            </AdminFormActions>
        </form>
    );
};

const ComponentInner: React.FC = () => {
    const { data: banner, isLoading, error } = useSiteBanner();

    if (isLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="Le bandeau n’a pas pu être chargé" role="alert">
                {error.message}
            </Alert>
        );
    }

    return <Form banner={banner ?? null} />;
};

const Component: React.FC = () => (
    <LayoutAdmin title="Bandeau d’information">
        <div className={classes.page}>
            <ComponentInner />
        </div>
    </LayoutAdmin>
);

export default Component;
