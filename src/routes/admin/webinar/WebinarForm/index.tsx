import React, { useState } from 'react';

import { webinarEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import RichTextField from '@/components/admin/RichTextField';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import Modal from '@/components/dsfr/Modal';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { Webinar } from '@/models/help-center';
import api, { ApiError } from '@/utils/api';
import { UseFormReturnType, isNotEmpty, useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import { UseMutationResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parse } from 'date-fns';
import { Link, useParams } from 'react-router-dom';
import classes from './index.module.scss';

const BACK_URL = '/admin/webinars';
const FIELD_NAMES = [
    'title',
    'description',
    'date',
    'startTime',
    'endTime',
    'registrationUrl',
    'visioUrl',
    'replayUrl',
] as const;

interface FormValues {
    title: string;
    description: string;
    date: Date | null;
    // "HH:MM" from the time inputs, "" when left empty.
    startTime: string;
    endTime: string;
    registrationUrl: string;
    visioUrl: string;
    replayUrl: string;
}

const EMPTY_FORM_VALUES: FormValues = {
    title: '',
    description: '',
    date: null,
    startTime: '',
    endTime: '',
    registrationUrl: '',
    visioUrl: '',
    replayUrl: '',
};

const webinarToFormValues = (webinar: Webinar): FormValues => ({
    title: webinar.title,
    description: webinar.description,
    date: parse(webinar.date, 'yyyy-MM-dd', new Date()),
    startTime: webinar.startTime ?? '',
    endTime: webinar.endTime ?? '',
    registrationUrl: webinar.registrationUrl ?? '',
    visioUrl: webinar.visioUrl ?? '',
    replayUrl: webinar.replayUrl ?? '',
});

const postForm = (values: FormValues, uuid?: string) => {
    const body = {
        title: values.title,
        description: values.description,
        date: values.date ? format(values.date, 'yyyy-MM-dd') : null,
        startTime: values.startTime || null,
        endTime: values.endTime || null,
        registrationUrl: values.registrationUrl || null,
        visioUrl: values.visioUrl || null,
        replayUrl: values.replayUrl || null,
    };

    if (uuid) {
        return api<Webinar>(webinarEndpoints.detail(uuid), { method: 'PATCH', body });
    }
    return api<Webinar>(webinarEndpoints.create, { method: 'POST', body });
};

const validateOptionalUrl = (value: string) => {
    if (!value) {
        return null;
    }

    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) ? null : 'Le lien doit commencer par https://';
    } catch {
        return "Le format du lien est invalide (ex : 'https://…')";
    }
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
}

const Form: React.FC<FormProps> = ({ uuid, initialValues }) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();
    const queryClient = useQueryClient();
    const [deleteModalOpened, { open: openDeleteModal, close: closeDeleteModal }] = useDisclosure(false);

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            title: isNotEmpty('Le titre du webinaire est requis'),
            date: isNotEmpty('La date du webinaire est requise'),
            startTime: (value, values) =>
                !value && values.endTime ? 'Renseignez l’heure de début et l’heure de fin, ou aucune des deux' : null,
            endTime: (value, values) => {
                if (!value && values.startTime) {
                    return 'Renseignez l’heure de début et l’heure de fin, ou aucune des deux';
                }
                if (value && values.startTime && value <= values.startTime) {
                    return 'L’heure de fin doit être postérieure à l’heure de début';
                }
                return null;
            },
            registrationUrl: validateOptionalUrl,
            visioUrl: validateOptionalUrl,
            replayUrl: validateOptionalUrl,
        },
    });

    const onSaved = () => {
        form.resetDirty();
        queryClient.invalidateQueries({ queryKey: [webinarEndpoints.list] });
        if (uuid) {
            queryClient.removeQueries({ queryKey: [webinarEndpoints.detail(uuid)] });
        }
        navigate(BACK_URL);
    };

    const onError = (error: ApiError) => {
        setError(error);
        if (error.body) {
            // @ts-expect-error types do not match
            form.setErrors(error.body);
        }
    };

    const mutation: UseMutationResult<Webinar, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid),
        onSuccess: onSaved,
        onError,
    });

    const deleteMutation: UseMutationResult<void, ApiError, string> = useMutation({
        mutationFn: (uuid: string) => api<void>(webinarEndpoints.detail(uuid), { method: 'DELETE' }),
        onSuccess: onSaved,
        onError: (error) => {
            closeDeleteModal();
            setError(error);
        },
    });

    const isPending = mutation.status === 'pending' || deleteMutation.status === 'pending';
    const label = uuid ? 'Modifier un webinaire' : 'Ajouter un webinaire';

    return (
        <form onSubmit={form.onSubmit((values) => mutation.mutate(values))} noValidate>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FIELD_NAMES} /> : null}

            <Input
                withAsterisk
                label="Titre"
                placeholder="Webinaire produit : les nouveautés d’AIGLE"
                {...form.getInputProps('title')}
            />

            <RichTextField
                label="Description"
                initialContent={initialValues.description}
                onChange={(html) => form.setFieldValue('description', html)}
                error={form.errors.description}
            />

            <h2 className="fr-h5 fr-mt-5w fr-mb-1w">Date et horaire</h2>
            <p className="fr-text--sm fr-hint-text fr-mb-3w">
                En heure de Paris : c’est l’heure affichée aux utilisateurs, où qu’ils soient. Sans horaire, le
                webinaire reste dans « Prochains webinaires » jusqu’à la fin de la journée et n’est jamais signalé « en
                cours ».
            </p>
            <Input
                className={classes.date}
                withAsterisk
                label="Date"
                type="date"
                value={form.values.date ? format(form.values.date, 'yyyy-MM-dd') : ''}
                // local midnight: `new Date("YYYY-MM-DD")` would be UTC midnight, the day before in UTC- zones
                onChange={(event) => {
                    const value = event.currentTarget.value;
                    form.setFieldValue('date', value ? parse(value, 'yyyy-MM-dd', new Date()) : null);
                }}
                onBlur={() => form.validateField('date')}
                error={form.errors.date}
            />
            <div className={classes.times}>
                <Input label="Heure de début" type="time" {...form.getInputProps('startTime')} />
                <Input label="Heure de fin" type="time" {...form.getInputProps('endTime')} />
            </div>

            <h2 className="fr-h5 fr-mt-5w fr-mb-3w">Liens</h2>
            <Input
                label="Lien d’inscription"
                hint="Bouton « S’inscrire » tant que le webinaire n’est pas passé"
                placeholder="https://…"
                {...form.getInputProps('registrationUrl')}
            />
            <Input
                label="Lien de la visio"
                hint="Bouton « Lien de connexion », et « Rejoindre la visio » pendant le webinaire"
                placeholder="https://visio.numerique.gouv.fr/…"
                {...form.getInputProps('visioUrl')}
            />
            <Input
                label="Lien du replay"
                hint="Une vidéo tube.numerique.gouv.fr ou Loom se lit dans le centre d’aide, tout autre lien s’ouvre dans un nouvel onglet"
                placeholder="https://tube.numerique.gouv.fr/w/…"
                {...form.getInputProps('replayUrl')}
            />

            <div className={classes.footer}>
                {uuid ? (
                    <button
                        className="fr-btn fr-btn--tertiary fr-btn--icon-left fr-icon-delete-line"
                        disabled={isPending}
                        type="button"
                        onClick={openDeleteModal}
                    >
                        Supprimer
                    </button>
                ) : null}
                <AdminFormActions>
                    <Link
                        className="fr-btn fr-btn--secondary"
                        to={buildPath(BACK_URL)}
                        aria-disabled={isPending || undefined}
                    >
                        Annuler
                    </Link>
                    <button
                        className="fr-btn fr-btn--icon-left fr-icon-calendar-event-line"
                        disabled={isPending}
                        aria-busy={mutation.status === 'pending' || undefined}
                        type="submit"
                    >
                        {mutation.status === 'pending' ? 'Enregistrement…' : label}
                    </button>
                </AdminFormActions>
            </div>

            {uuid ? (
                <Modal
                    opened={deleteModalOpened}
                    onClose={closeDeleteModal}
                    title="Supprimer le webinaire"
                    footer={
                        // the DSFR modal footer: primary action first, shown on the right
                        <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg fr-btns-group--icon-left">
                            <button
                                type="button"
                                className="fr-btn fr-btn--icon-left fr-icon-delete-line"
                                disabled={isPending}
                                aria-busy={deleteMutation.status === 'pending' || undefined}
                                onClick={() => deleteMutation.mutate(uuid)}
                            >
                                {deleteMutation.status === 'pending' ? 'Suppression…' : 'Supprimer'}
                            </button>
                            <button
                                type="button"
                                className="fr-btn fr-btn--secondary"
                                onClick={closeDeleteModal}
                                disabled={isPending}
                            >
                                Annuler
                            </button>
                        </div>
                    }
                >
                    <p>« {initialValues.title} » ne sera plus affiché dans le centre d’aide.</p>
                </Modal>
            ) : null}
        </form>
    );
};

const ComponentInner: React.FC = () => {
    const { uuid } = useParams();

    const {
        isLoading,
        error,
        data: initialValues,
    } = useQuery({
        queryKey: [webinarEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: async () => webinarToFormValues(await api<Webinar>(webinarEndpoints.detail(String(uuid)))),
    });

    if (isLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="Le webinaire n’a pas pu être chargé" role="alert">
                {error.message}
            </Alert>
        );
    }

    return <Form uuid={uuid} initialValues={initialValues || EMPTY_FORM_VALUES} />;
};

const Component: React.FC = () => {
    return (
        <LayoutAdminForm title="Formulaire webinaire" backText="Liste des webinaires" backUrl={BACK_URL}>
            <ComponentInner />
        </LayoutAdminForm>
    );
};

export default Component;
