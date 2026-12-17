import React, { useState } from 'react';

import { customZoneEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import { trackAdminFormRejectedByServer } from '@/components/admin/tracking';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import ColorInput from '@/components/dsfr/ColorInput';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import Textarea from '@/components/dsfr/Textarea';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useAuth } from '@/store/slices/auth';
import api, { ApiError } from '@/utils/api';
import { UseFormReturnType, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import { GeoCustomZoneCategory } from '@/models/geo/geo-custom-zone-category';

const BACK_URL = '/admin/custom-zones';

interface FormValues {
    name: string;
    nameShort: string;
    color: string;
    description: string;
}

const FORM_FIELD_NAMES: (keyof FormValues)[] = ['name', 'nameShort', 'color'];

const postForm = (values: FormValues, uuid?: string) => {
    const values_ = {
        ...values,
        description: values.description.trim() || null,
    };

    if (!uuid) {
        return api<GeoCustomZoneCategory>(customZoneEndpoints.category.create, {
            method: 'POST',
            body: values_,
        });
    }
    return api<GeoCustomZoneCategory>(customZoneEndpoints.category.detail(uuid), {
        method: 'PATCH',
        body: values_,
    });
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
}

const Form: React.FC<FormProps> = ({ uuid, initialValues }: FormProps) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();
    const { userMe } = useAuth();
    // The API lets only a SUPER_ADMIN write categories: anyone else gets a read-only form.
    const readOnly = userMe?.userRole !== 'SUPER_ADMIN';
    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
    });

    const mutation: UseMutationResult<GeoCustomZoneCategory, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid),
        onSuccess: () => {
            form.resetDirty();
            navigate(BACK_URL);
        },
        onError: (error) => {
            trackAdminFormRejectedByServer('Catégorie', error);
            setError(error);
            if (error.body && typeof error.body === 'object') {
                form.setErrors(error.body as Record<string, string>);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };
    const label = uuid ? 'Modifier une catégorie' : 'Ajouter une catégorie';

    return (
        <form onSubmit={form.onSubmit(handleSubmit)}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}
            {readOnly ? (
                <Alert type="info" small className="fr-mb-3w">
                    Seule l&apos;équipe Aigle peut créer ou modifier une catégorie de zones.
                </Alert>
            ) : null}
            <Input
                withAsterisk
                disabled={readOnly}
                label="Nom de la catégorie"
                placeholder="Ma catégorie"
                key={form.key('name')}
                {...form.getInputProps('name')}
            />
            <Input
                disabled={readOnly}
                label="Nom court de la catégorie"
                placeholder="Cat"
                key={form.key('nameShort')}
                {...form.getInputProps('nameShort')}
                // the API sends null for a category without one
                value={form.values.nameShort ?? ''}
            />
            <Textarea
                label="Description"
                hint="Texte indicatif affiché sous la couche dans le panneau « Couches » de la carte"
                placeholder="Texte indicatif sur la couche si nécessaire."
                rows={3}
                key={form.key('description')}
                {...form.getInputProps('description')}
            />
            <ColorInput
                withAsterisk
                disabled={readOnly}
                label="Couleur de la catégorie"
                placeholder="#000000"
                key={form.key('color')}
                {...form.getInputProps('color')}
            />

            <AdminFormActions>
                <Link className="fr-btn fr-btn--secondary" to={buildPath(BACK_URL)}>
                    Annuler
                </Link>
                <button
                    className="fr-btn fr-btn--icon-left fr-icon-save-line"
                    type="submit"
                    disabled={mutation.status === 'pending' || readOnly}
                    aria-busy={mutation.status === 'pending' || undefined}
                >
                    {mutation.status === 'pending' ? 'Enregistrement…' : label}
                </button>
            </AdminFormActions>
        </form>
    );
};

const EMPTY_FORM_VALUES: FormValues = {
    color: '',
    name: '',
    nameShort: '',
    description: '',
};

interface ComponentInnerProps {
    uuid?: string;
}

const ComponentInner: React.FC<ComponentInnerProps> = ({ uuid }) => {
    const fetchData = async () => {
        if (!uuid) {
            return;
        }

        const data = await api<GeoCustomZoneCategory>(customZoneEndpoints.category.detail(uuid));
        const initialValues: FormValues = {
            name: data.name,
            nameShort: data.nameShort,
            color: data.color,
            description: data.description || '',
        };

        return initialValues;
    };

    const { isLoading, error, data } = useQuery({
        queryKey: [customZoneEndpoints.category.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    if (isLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="La catégorie n’a pas pu être chargée" role="alert">
                {error.message}
            </Alert>
        );
    }

    return <Form uuid={uuid} initialValues={data || EMPTY_FORM_VALUES} />;
};

const Component: React.FC = () => {
    const { uuid } = useParams();

    return (
        <LayoutAdminForm title="Formulaire catégorie de zone" backText="Liste des zones" backUrl={BACK_URL}>
            <ComponentInner uuid={uuid} />
        </LayoutAdminForm>
    );
};

export default Component;
