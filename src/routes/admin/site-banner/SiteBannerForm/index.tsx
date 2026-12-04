import React from 'react';

import { siteBannerEndpoints } from '@/api/endpoints';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdmin from '@/components/admin/LayoutAdmin';
import RichTextField from '@/components/admin/RichTextField';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import { SiteBannerNotice } from '@/components/SiteBanner';
import ErrorCard from '@/components/ui/ErrorCard';
import Loader from '@/components/ui/Loader';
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
import {
    ActionIcon,
    Button,
    Group,
    Input,
    Radio,
    SegmentedControl,
    Stack,
    Switch,
    Text,
    TextInput,
} from '@mantine/core';
import { isNotEmpty, useForm, UseFormReturnType } from '@mantine/form';
import { IconDeviceFloppy, IconPlus, IconTrash } from '@tabler/icons-react';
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

// DRF nests the errors of the links ({ links: { 1: { url: [...] } } }, a list before DRF 3.18): Mantine wants « links.1.url »
const flattenErrors = (value: unknown, path = ''): Record<string, string> => {
    if (typeof value === 'string') {
        return { [path]: value };
    }

    if (Array.isArray(value)) {
        if (value.every((item) => typeof item === 'string')) {
            return value.length ? { [path]: value.join(' ') } : {};
        }

        return Object.assign({}, ...value.map((item, index) => flattenErrors(item, `${path}.${index}`)));
    }

    if (value && typeof value === 'object') {
        return Object.assign(
            {},
            ...Object.entries(value).map(([key, item]) => flattenErrors(item, path ? `${path}.${key}` : key)),
        );
    }

    return {};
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
                form.setErrors(flattenErrors(error.body));
            }
        },
    });

    const { links } = form.values;

    return (
        <form onSubmit={form.onSubmit((values) => mutation.mutate(values))}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1>Bandeau d’information</h1>
            <Text size="sm" c="dimmed">
                Un message affiché en haut de la page de connexion, de toutes les pages de l’application (pour tous les
                utilisateurs connectés), ou des deux, tant qu’il est affiché.
                {banner
                    ? ` Dernière modification le ${format(new Date(banner.updatedAt), "dd/MM/yyyy 'à' HH:mm")}.`
                    : null}
            </Text>

            {mutation.isError ? <AdminFormError error={mutation.error} fieldNames={FIELD_NAMES} /> : null}

            <Switch
                mt="lg"
                size="md"
                label="Afficher le bandeau"
                description="Masqué, il reste enregistré ici et peut être réaffiché à tout moment"
                key={form.key('visible')}
                {...form.getInputProps('visible', { type: 'checkbox' })}
            />

            <Radio.Group
                mt="md"
                label="Où l’afficher"
                value={form.values.placement}
                onChange={(value) => form.setFieldValue('placement', value as SiteBannerPlacement)}
                error={form.errors.placement}
            >
                <Stack mt="xs" gap="xs">
                    {SITE_BANNER_PLACEMENTS.map((value) => (
                        <Radio key={value} value={value} label={SITE_BANNER_PLACEMENT_LABELS[value]} />
                    ))}
                </Stack>
            </Radio.Group>

            <Input.Wrapper mt="md" label="Type" description="Il fixe la couleur et l’icône du bandeau">
                <SegmentedControl
                    className={classes['type-control']}
                    data={SITE_BANNER_TYPES.map((value) => ({ value, label: SITE_BANNER_TYPE_LABELS[value] }))}
                    value={form.values.bannerType}
                    onChange={(value) => form.setFieldValue('bannerType', value as SiteBannerType)}
                />
            </Input.Wrapper>

            <TextInput
                mt="md"
                withAsterisk
                label="Titre"
                placeholder="Passez à ProConnect avant le 3 décembre"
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
                Des liens affichés en boutons sous le texte, ouverts dans un nouvel onglet ({MAX_LINKS} au plus). Le
                premier est mis en avant.
            </Text>
            {links.map((_, index) => (
                <Group key={form.key(`links.${index}`)} mt="md" align="flex-start" wrap="nowrap">
                    <TextInput
                        className={classes['link-label']}
                        withAsterisk
                        label="Libellé"
                        placeholder="Passer à ProConnect"
                        maxLength={100}
                        key={form.key(`links.${index}.label`)}
                        {...form.getInputProps(`links.${index}.label`)}
                    />
                    <TextInput
                        className={classes['link-url']}
                        withAsterisk
                        label="Lien"
                        placeholder="https://…"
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

            <h2 className="form-sub-title">Aperçu</h2>
            <Text size="sm" c="dimmed">
                {form.values.visible
                    ? `Le bandeau tel qu’il sera affiché ${PLACEMENT_PREVIEW[form.values.placement]} une fois enregistré.`
                    : 'Le bandeau est masqué : il ne sera affiché à personne.'}
            </Text>
            <div className={classes.preview}>
                <SiteBannerNotice
                    banner={{ ...form.values, title: form.values.title || 'Titre du bandeau' }}
                    className={form.values.visible ? undefined : classes['preview-hidden']}
                />
            </div>

            <div className="form-actions">
                <Button
                    type="submit"
                    disabled={mutation.isPending}
                    loading={mutation.isPending}
                    leftSection={<IconDeviceFloppy />}
                >
                    Enregistrer
                </Button>
            </div>
        </form>
    );
};

const ComponentInner: React.FC = () => {
    const { data: banner, isLoading, error } = useSiteBanner();

    if (isLoading) {
        return <Loader />;
    }

    if (error) {
        return <ErrorCard>{error.message}</ErrorCard>;
    }

    return <Form banner={banner ?? null} />;
};

const Component: React.FC = () => (
    <LayoutAdmin title="Bandeau d’information">
        <ComponentInner />
    </LayoutAdmin>
);

export default Component;
