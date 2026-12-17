import React, { useState } from 'react';

import { customZoneEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import {
    trackAdminFormRejectedByClient,
    trackAdminFormRejectedByServer,
    trackAdminZoneCreated,
} from '@/components/admin/tracking';
import Alert from '@/components/dsfr/Alert';
import ColorInput from '@/components/dsfr/ColorInput';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import Select from '@/components/dsfr/Select';
import Textarea from '@/components/dsfr/Textarea';
import api, { ApiError } from '@/utils/api';
import { isNotEmpty, useForm, UseFormReturnType } from '@mantine/form';
import { useMutation, UseMutationResult, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import GeoCollectivitiesMultiSelects from '@/components/FormFields/GeoCollectivitiesMultiSelects';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { CollectivityType, collectivityTypes } from '@/models/geo/_common';
import {
    GeoCustomZoneDetail,
    GeoCustomZoneStatus,
    geoCustomZoneStatuses,
    GeoCustomZoneType,
    geoCustomZoneTypes,
    GeoCustomZoneWithCollectivities,
} from '@/models/geo/geo-custom-zone';
import { GeoCustomZoneCategory } from '@/models/geo/geo-custom-zone-category';
import { UserRole } from '@/models/user';
import { useAuth } from '@/store/slices/auth';
import { GEO_CUSTOM_ZONE_STATUSES_NAMES_MAP, GEO_CUSTOM_ZONE_TYPES_NAMES_MAP } from '@/utils/constants';
import { GeoValues, geoZoneToGeoOption } from '@/utils/geojson';

const BACK_URL = '/admin/custom-zones';

interface FormValues {
    name: string;
    nameShort: string;
    color: string;
    description: string;
    geoCustomZoneStatus: GeoCustomZoneStatus;
    geoCustomZoneType: GeoCustomZoneType;
    communesUuids: string[];
    epcisUuids: string[];
    departmentsUuids: string[];
    regionsUuids: string[];
    geoCustomZoneCategoryUuid?: string;
}

const FORM_FIELD_NAMES: (keyof FormValues)[] = [
    'name',
    'nameShort',
    'color',
    'geoCustomZoneStatus',
    'geoCustomZoneType',
    'communesUuids',
    'epcisUuids',
    'departmentsUuids',
    'regionsUuids',
    'geoCustomZoneCategoryUuid',
];

// The API ignores the perimeter sent by anyone but a SUPER_ADMIN.
const PERIMETER_READ_ONLY_REASON = 'Seule l’équipe Aigle peut modifier le périmètre d’une zone';
const PERIMETER_READ_ONLY = collectivityTypes.reduce<Partial<Record<CollectivityType, string>>>(
    (disabled, collectivityType) => ({ ...disabled, [collectivityType]: PERIMETER_READ_ONLY_REASON }),
    {},
);

const postForm = (values: FormValues, uuid?: string) => {
    const values_ = {
        ...values,
        color: values.color || null,
        description: values.description.trim() || null,
    };

    if (!uuid) {
        return api<GeoCustomZoneDetail>(customZoneEndpoints.create, { method: 'POST', body: values_ });
    }
    return api<GeoCustomZoneDetail>(customZoneEndpoints.detail(uuid), { method: 'PATCH', body: values_ });
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
    initialGeoSelectedValues?: GeoValues;
    geoCustomZoneCategories: GeoCustomZoneCategory[];
}

const Form: React.FC<FormProps> = ({ uuid, initialValues, initialGeoSelectedValues, geoCustomZoneCategories }) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();
    const { userMe } = useAuth();

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            color: (value: string, formValues: FormValues) => {
                if (formValues.geoCustomZoneCategoryUuid) {
                    return undefined;
                }

                return isNotEmpty("La couleur est requise si aucune catégorie n'est sélectionnée")(value);
            },
        },
    });

    const mutation: UseMutationResult<GeoCustomZoneDetail, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid),
        onSuccess: (_, values) => {
            form.resetDirty();
            if (!uuid) {
                trackAdminZoneCreated(values.geoCustomZoneCategoryUuid);
            }
            navigate(BACK_URL);
        },
        onError: (error) => {
            trackAdminFormRejectedByServer('Zone', error);
            setError(error);
            if (error.body && typeof error.body === 'object') {
                form.setErrors(error.body as Record<string, string>);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    const isSuperAdmin = userMe?.userRole === 'SUPER_ADMIN';
    const cannotEdit = !isSuperAdmin && initialValues.geoCustomZoneType === 'COMMON';

    const label = uuid ? 'Modifier une zone' : 'Ajouter une zone';

    return (
        <form onSubmit={form.onSubmit(handleSubmit, (errors) => trackAdminFormRejectedByClient('Zone', errors))}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}
            {cannotEdit ? (
                <Alert type="info" small className="fr-mb-3w">
                    Vous ne pouvez pas modifier cette zone car elle est gérée niveau global
                </Alert>
            ) : null}

            <Select
                label="Catégorie"
                hint="Ne sélectionner aucune catégorie pour donner une couleur spécifique à cette zone"
                options={[
                    { value: '', label: 'Aucune catégorie' },
                    ...geoCustomZoneCategories.map((category) => ({
                        value: category.uuid,
                        label: category.name,
                    })),
                ]}
                key={form.key('geoCustomZoneCategoryUuid')}
                {...form.getInputProps('geoCustomZoneCategoryUuid')}
                value={form.values.geoCustomZoneCategoryUuid ?? ''}
                // « Aucune catégorie » sends null, as clearing the former select did
                onChange={(value) =>
                    form.setFieldValue('geoCustomZoneCategoryUuid', (value || null) as string | undefined)
                }
            />

            <Input
                withAsterisk
                label="Nom de la zone"
                disabled={cannotEdit}
                placeholder="Ma zone"
                key={form.key('name')}
                {...form.getInputProps('name')}
            />
            <Input
                label="Nom court de la zone"
                disabled={cannotEdit}
                placeholder="Zone"
                key={form.key('nameShort')}
                {...form.getInputProps('nameShort')}
                // the API sends null for a zone without one
                value={form.values.nameShort ?? ''}
            />
            <Textarea
                label="Description"
                hint="Texte indicatif affiché sous la couche dans le panneau « Couches » de la carte"
                disabled={cannotEdit}
                placeholder="Texte indicatif sur la couche si nécessaire."
                rows={3}
                key={form.key('description')}
                {...form.getInputProps('description')}
            />
            {!form.getValues().geoCustomZoneCategoryUuid ? (
                <ColorInput
                    withAsterisk
                    label="Couleur de la zone"
                    placeholder="#000000"
                    disabled={cannotEdit}
                    key={form.key('color')}
                    {...form.getInputProps('color')}
                />
            ) : null}
            {userMe?.userRole === 'SUPER_ADMIN' ? (
                <Select
                    label="Statut"
                    withAsterisk
                    options={geoCustomZoneStatuses.map((role) => ({
                        value: role,
                        label: GEO_CUSTOM_ZONE_STATUSES_NAMES_MAP[role],
                    }))}
                    key={form.key('geoCustomZoneStatus')}
                    {...form.getInputProps('geoCustomZoneStatus')}
                />
            ) : null}

            {userMe?.userRole === 'SUPER_ADMIN' ? (
                <Select
                    label="Type"
                    withAsterisk
                    disabled={cannotEdit}
                    hint={`Le type « ${GEO_CUSTOM_ZONE_TYPES_NAMES_MAP.COLLECTIVITY_MANAGED} » signifie que la zone peut être gérée par la ou les collectivités qui y ont accès`}
                    options={geoCustomZoneTypes.map((role) => ({
                        value: role,
                        label: GEO_CUSTOM_ZONE_TYPES_NAMES_MAP[role],
                    }))}
                    key={form.key('geoCustomZoneType')}
                    {...form.getInputProps('geoCustomZoneType')}
                />
            ) : null}

            <h2 className="fr-h5 fr-mt-5w fr-mb-2w">Périmètre</h2>
            {isSuperAdmin || uuid ? (
                <GeoCollectivitiesMultiSelects
                    form={form}
                    codesPasteEnabled
                    initialGeoSelectedValues={initialGeoSelectedValues}
                    disabledCollectivityTypes={isSuperAdmin ? undefined : PERIMETER_READ_ONLY}
                />
            ) : (
                <Alert type="info" small>
                    Le périmètre de la zone sera défini par l&apos;équipe Aigle : la zone restera inactive jusque-là.
                </Alert>
            )}

            <AdminFormActions>
                <Link className="fr-btn fr-btn--secondary" to={buildPath(BACK_URL)}>
                    Annuler
                </Link>
                <button
                    className="fr-btn fr-btn--icon-left fr-icon-save-line"
                    type="submit"
                    disabled={mutation.status === 'pending' || cannotEdit}
                    aria-busy={mutation.status === 'pending' || undefined}
                >
                    {mutation.status === 'pending' ? 'Enregistrement…' : label}
                </button>
            </AdminFormActions>
        </form>
    );
};

const fetchGeoCustomZoneCategories = () => api<GeoCustomZoneCategory[]>(customZoneEndpoints.category.list);

const getEmptyFormValues = (userRole: UserRole): FormValues => {
    const emptyFormValues: FormValues = {
        name: '',
        nameShort: '',
        color: '',
        description: '',
        geoCustomZoneStatus: 'ACTIVE',
        geoCustomZoneType: 'COLLECTIVITY_MANAGED',
        communesUuids: [],
        epcisUuids: [],
        departmentsUuids: [],
        regionsUuids: [],
        geoCustomZoneCategoryUuid: undefined,
    };

    if (userRole === 'SUPER_ADMIN') {
        emptyFormValues.geoCustomZoneType = 'COMMON';
    }

    return emptyFormValues;
};

interface ComponentInnerProps {
    uuid?: string;
}

const ComponentInner: React.FC<ComponentInnerProps> = ({ uuid }) => {
    const { userMe } = useAuth();

    const fetchData = async () => {
        if (!uuid) {
            return;
        }

        const data = await api<GeoCustomZoneWithCollectivities>(customZoneEndpoints.detail(uuid), {
            params: {
                with_collectivities: true,
            },
        });
        const initialValues: FormValues = {
            name: data.name,
            nameShort: data.nameShort,
            color: data.color || '',
            description: data.description || '',
            geoCustomZoneStatus: data.geoCustomZoneStatus,
            geoCustomZoneType: data.geoCustomZoneType,
            communesUuids: data.communes.map((commune) => commune.uuid),
            epcisUuids: data.epcis.map((epci) => epci.uuid),
            departmentsUuids: data.departments.map((department) => department.uuid),
            regionsUuids: data.regions.map((region) => region.uuid),
            geoCustomZoneCategoryUuid: data.geoCustomZoneCategory?.uuid,
        };
        const initialGeoSelectedValues: GeoValues = {
            region: data.regions.map((region) => geoZoneToGeoOption(region)),
            department: data.departments.map((department) => geoZoneToGeoOption(department)),
            epci: data.epcis.map((epci) => geoZoneToGeoOption(epci)),
            commune: data.communes.map((commune) => geoZoneToGeoOption(commune)),
        };

        return { initialValues, initialGeoSelectedValues };
    };

    const { isLoading, error, data } = useQuery({
        queryKey: [customZoneEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    const { data: geoCustomZoneCategories } = useQuery({
        queryKey: [customZoneEndpoints.category.list],
        queryFn: () => fetchGeoCustomZoneCategories(),
    });

    if (isLoading || !geoCustomZoneCategories) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="La zone n’a pas pu être chargée" role="alert">
                {error.message}
            </Alert>
        );
    }

    return (
        <Form
            uuid={uuid}
            initialValues={data?.initialValues || getEmptyFormValues(userMe?.userRole || 'ADMIN')}
            initialGeoSelectedValues={data?.initialGeoSelectedValues}
            geoCustomZoneCategories={geoCustomZoneCategories}
        />
    );
};

const Component: React.FC = () => {
    const { uuid } = useParams();

    return (
        <LayoutAdminForm title="Formulaire zone" backText="Liste des zones" backUrl={BACK_URL}>
            <ComponentInner uuid={uuid} />
        </LayoutAdminForm>
    );
};

export default Component;
