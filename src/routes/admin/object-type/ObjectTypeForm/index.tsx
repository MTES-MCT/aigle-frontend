import React, { useState } from 'react';

import { objectTypeEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import ColorInput from '@/components/dsfr/ColorInput';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import NumberInput from '@/components/dsfr/NumberInput';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { ObjectType, ObjectTypeDetail } from '@/models/object-type';
import api, { ApiError } from '@/utils/api';
import { UseFormReturnType, isNotEmpty, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

const BACK_URL = '/admin/object-types';
const FORM_FIELD_NAMES = ['name', 'color', 'prescriptionDurationYears'] as const;

interface FormValues {
    name: string;
    color: string;
    prescriptionDurationYears: number | null;
}

const postForm = (values: FormValues, uuid?: string) => {
    const values_ = {
        ...values,
        prescriptionDurationYears: values.prescriptionDurationYears ? Number(values.prescriptionDurationYears) : null,
    };

    if (uuid) {
        return api<ObjectType>(objectTypeEndpoints.detail(uuid), { method: 'PATCH', body: values_ });
    }
    return api<ObjectType>(objectTypeEndpoints.create, { method: 'POST', body: values_ });
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
}

const Form: React.FC<FormProps> = ({ uuid, initialValues }) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            name: isNotEmpty('Le nom du type est requis'),
            color: isNotEmpty('La couleur du type est requise'),
            // the former field refused a minus sign; a native number field takes it
            prescriptionDurationYears: (value) =>
                typeof value === 'number' && value < 0 ? 'La durée de prescription doit être positive' : null,
        },
    });

    const mutation: UseMutationResult<ObjectType, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid),
        onSuccess: () => {
            form.resetDirty();
            navigate(BACK_URL);
        },
        onError: (error) => {
            setError(error);
            if (error.body && typeof error.body === 'object') {
                form.setErrors(error.body as Record<string, string>);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    const label = uuid ? "Modifier un type d'objet" : "Ajouter un type d'objet";

    const pending = mutation.status === 'pending';

    return (
        <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}
            <Input withAsterisk label="Nom du type d'objet" placeholder="Mon type" {...form.getInputProps('name')} />
            <ColorInput
                withAsterisk
                label="Couleur du type d'objet"
                hint="Code hexadécimal, ou choisissez dans la palette"
                placeholder="#000000"
                {...form.getInputProps('color')}
            />
            <NumberInput
                label="Prescription (en années)"
                hint="Laisser vide si la prescription ne s'applique pas à ce type d'objet"
                placeholder="5"
                min={0}
                allowDecimal={false}
                {...form.getInputProps('prescriptionDurationYears')}
            />

            <AdminFormActions>
                <Link
                    className="fr-btn fr-btn--secondary"
                    to={buildPath(BACK_URL)}
                    aria-disabled={pending || undefined}
                >
                    Annuler
                </Link>
                <button
                    type="submit"
                    className="fr-btn fr-btn--icon-left fr-icon-save-line"
                    disabled={pending}
                    aria-busy={pending || undefined}
                >
                    {pending ? 'Enregistrement…' : label}
                </button>
            </AdminFormActions>
        </form>
    );
};

const EMPTY_FORM_VALUES: FormValues = {
    name: '',
    color: '',
    prescriptionDurationYears: null,
};

const ComponentInner: React.FC = () => {
    const { uuid } = useParams();

    const fetchData = () => {
        if (!uuid) {
            return Promise.resolve(undefined);
        }
        return api<ObjectTypeDetail>(objectTypeEndpoints.detail(uuid));
    };

    const {
        isLoading,
        error,
        data: initialValues,
    } = useQuery({
        queryKey: [objectTypeEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    if (isLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="Le type d'objet n'a pas pu être chargé">
                {error.message}
            </Alert>
        );
    }

    return <Form uuid={uuid} initialValues={initialValues || EMPTY_FORM_VALUES} />;
};

const Component: React.FC = () => {
    return (
        <LayoutAdminForm title="Formulaire type d'objet" backText="Liste des types d'objets" backUrl={BACK_URL}>
            <ComponentInner />
        </LayoutAdminForm>
    );
};

export default Component;
