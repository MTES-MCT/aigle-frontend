import React, { useMemo, useState } from 'react';

import { objectTypeCategoryEndpoints, objectTypeEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import Select from '@/components/dsfr/Select';
import Table from '@/components/dsfr/Table';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { ObjectType } from '@/models/object-type';
import {
    ObjectTypeCategory,
    ObjectTypeCategoryDetail,
    ObjectTypeCategoryObjectTypeStatus,
    objectTypeCategoryObjectTypeStatuses,
} from '@/models/object-type-category';
import api, { ApiError } from '@/utils/api';
import { OBJECT_TYPE_CATEGROY_OBJECT_TYPE_STATUSES_NAMES_MAP } from '@/utils/constants';
import { UseFormReturnType, isNotEmpty, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import classes from './index.module.scss';

const BACK_URL = '/admin/object-type-categories';
const FORM_FIELD_NAMES = ['name', 'objectTypeCategoryObjectTypes'] as const;

const STATUS_OPTIONS = objectTypeCategoryObjectTypeStatuses.map((status) => ({
    value: status,
    label: OBJECT_TYPE_CATEGROY_OBJECT_TYPE_STATUSES_NAMES_MAP[status],
}));

interface ObjectTypeCategoryObjectTypeInput {
    objectTypeUuid: string;
    objectTypeCategoryObjectTypeStatus: ObjectTypeCategoryObjectTypeStatus;
}

interface FormValues {
    name: string;
    objectTypeCategoryObjectTypes: ObjectTypeCategoryObjectTypeInput[];
}

const postForm = (values: FormValues, uuid?: string) => {
    if (uuid) {
        return api<ObjectTypeCategory>(objectTypeCategoryEndpoints.detail(uuid), {
            method: 'PATCH',
            body: values,
        });
    }
    return api<ObjectTypeCategory>(objectTypeCategoryEndpoints.create, { method: 'POST', body: values });
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
    objectTypes?: ObjectType[];
}

const Form: React.FC<FormProps> = ({ uuid, initialValues, objectTypes }) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            name: isNotEmpty('Le nom de la thématique est requis'),
        },
    });

    const mutation: UseMutationResult<ObjectTypeCategory, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid),
        onSuccess: () => {
            form.resetDirty();
            navigate(BACK_URL);
        },
        onError: (error) => {
            setError(error);
            if (error.body) {
                // @ts-expect-error types do not match
                form.setErrors(error.body);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    const label = uuid ? 'Modifier une thématique' : 'Ajouter une thématique';

    const objectTypesMap: Record<string, ObjectType> = useMemo(() => {
        return (objectTypes || []).reduce(
            (prev, curr) => ({
                ...prev,
                [curr.uuid]: curr,
            }),
            {},
        );
    }, [objectTypes]);

    const objectTypeCategoryObjectTypesUuidsSelected = form
        .getValues()
        .objectTypeCategoryObjectTypes.map(({ objectTypeUuid }) => objectTypeUuid);
    const objectTypesOptions = (objectTypes || [])
        .filter((ot) => !objectTypeCategoryObjectTypesUuidsSelected.includes(ot.uuid))
        .map(({ name, uuid }) => ({
            value: uuid,
            label: name,
        }));

    const pending = mutation.status === 'pending';
    const rows = form.getValues().objectTypeCategoryObjectTypes;

    return (
        <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}
            <Input
                withAsterisk
                label="Nom de la thématique"
                placeholder="Ma thématique"
                {...form.getInputProps('name')}
            />

            <h2 className="fr-h5 fr-mt-5w fr-mb-2w">Types d&apos;objets associés</h2>
            <Select
                label="Ajouter un type d'objet"
                hint="Il est ajouté avec le statut « Visible par défaut », modifiable ensuite"
                placeholder={objectTypes ? 'Choisir un type d’objet' : 'Chargement…'}
                disabled={!objectTypesOptions.length}
                value=""
                options={objectTypesOptions}
                onChange={(value) => {
                    if (!value) {
                        return;
                    }
                    form.setFieldValue('objectTypeCategoryObjectTypes', [
                        ...form.getValues().objectTypeCategoryObjectTypes,
                        { objectTypeUuid: value, objectTypeCategoryObjectTypeStatus: 'VISIBLE' },
                    ]);
                }}
            />

            {objectTypes ? (
                <Table caption="Types d'objets associés et leur statut" size="sm" bordered className={classes.table}>
                    <colgroup>
                        <col />
                        <col className={classes['status-col']} />
                        <col className={classes['action-col']} />
                    </colgroup>
                    <thead>
                        <tr>
                            <th scope="col">Type d&apos;objet</th>
                            <th scope="col">Statut</th>
                            <th scope="col">
                                <span className="fr-sr-only">Retirer</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(({ objectTypeUuid }, index) => {
                            const objectType = objectTypesMap[objectTypeUuid];

                            return (
                                <tr key={objectTypeUuid}>
                                    <td>
                                        <span className={classes['type-cell']}>
                                            <span
                                                className={classes.swatch}
                                                style={{ backgroundColor: objectType?.color }}
                                                aria-hidden="true"
                                            />
                                            {objectType?.name}
                                        </span>
                                    </td>
                                    <td>
                                        <Select
                                            className={classes['status-select']}
                                            label={`Statut de ${objectType?.name}`}
                                            labelHidden
                                            options={STATUS_OPTIONS}
                                            {...form.getInputProps(
                                                `objectTypeCategoryObjectTypes.${index}.objectTypeCategoryObjectTypeStatus`,
                                            )}
                                        />
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-line"
                                            title={`Retirer ${objectType?.name}`}
                                            onClick={() => form.removeListItem('objectTypeCategoryObjectTypes', index)}
                                        >
                                            {`Retirer ${objectType?.name}`}
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}

                        {rows.length === 0 ? (
                            <tr>
                                <td className={classes.empty} colSpan={3}>
                                    Cette thématique n&apos;a aucun type d&apos;objet associé
                                </td>
                            </tr>
                        ) : null}
                    </tbody>
                </Table>
            ) : (
                <Loader block />
            )}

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

const fetchObjectTypes = () => api<ObjectType[]>(objectTypeEndpoints.list);

const EMPTY_FORM_VALUES: FormValues = {
    name: '',
    objectTypeCategoryObjectTypes: [],
} as const;

const ComponentInner: React.FC = () => {
    const { uuid } = useParams();

    const fetchData = async () => {
        if (!uuid) {
            return;
        }

        const category = await api<ObjectTypeCategoryDetail>(objectTypeCategoryEndpoints.detail(uuid));
        const initialValues: FormValues = {
            ...category,
            objectTypeCategoryObjectTypes: category.objectTypeCategoryObjectTypes.map(
                ({ objectType, objectTypeCategoryObjectTypeStatus }) => ({
                    objectTypeUuid: objectType.uuid,
                    objectTypeCategoryObjectTypeStatus,
                }),
            ),
        };

        return initialValues;
    };

    const {
        isLoading,
        error,
        data: initialValues,
    } = useQuery({
        queryKey: [objectTypeCategoryEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    const { data: objectTypes } = useQuery({
        queryKey: [objectTypeEndpoints.list],
        queryFn: () => fetchObjectTypes(),
    });

    if (isLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="La thématique n'a pas pu être chargée">
                {error.message}
            </Alert>
        );
    }

    return <Form uuid={uuid} initialValues={initialValues || EMPTY_FORM_VALUES} objectTypes={objectTypes} />;
};

const Component: React.FC = () => {
    return (
        <LayoutAdminForm title="Formulaire thématique" backText="Liste des thématiques" backUrl={BACK_URL}>
            <ComponentInner />
        </LayoutAdminForm>
    );
};

export default Component;
