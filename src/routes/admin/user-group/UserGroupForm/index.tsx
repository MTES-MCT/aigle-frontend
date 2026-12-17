import React, { useState } from 'react';

import { customZoneEndpoints, objectTypeCategoryEndpoints, userGroupEndpoints, usersEndpoints } from '@/api/endpoints';
import GeoCollectivitiesMultiSelects from '@/components/FormFields/GeoCollectivitiesMultiSelects';
import AdminFormActions from '@/components/admin/AdminFormActions';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import MultiSelect from '@/components/dsfr/MultiSelect';
import Select from '@/components/dsfr/Select';
import ToggleSwitch from '@/components/dsfr/ToggleSwitch';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { CollectivityType } from '@/models/geo/_common';
import { GeoCustomZone } from '@/models/geo/geo-custom-zone';
import { ObjectType } from '@/models/object-type';
import { ObjectTypeCategory } from '@/models/object-type-category';
import { FeatureFlag, FeatureFlagOption, UserGroupDetail, UserGroupType, userGroupTypes } from '@/models/user-group';
import api, { ApiError } from '@/utils/api';
import { USER_GROUP_TYPES_NAMES_MAP } from '@/utils/constants';
import { GeoValues, geoZoneToGeoOption } from '@/utils/geojson';
import { UseFormReturnType, isNotEmpty, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Link, useParams } from 'react-router-dom';

const BACK_URL = '/admin/user-groups';

// A user-group is scoped to exactly ONE collectivity level — regions are not supported for now.
const COLLECTIVITY_TYPES_DISPLAYED = new Set<CollectivityType>(['department', 'epci', 'commune']);
const SINGLE_LEVEL_MESSAGE =
    'Un groupe utilisateurs ne peut être assigné qu’à un seul niveau de collectivité : des départements, des EPCI OU des communes.';

const COLLECTIVITY_ERROR_FIELDS = ['regionsUuids', 'departmentsUuids', 'epcisUuids', 'communesUuids'] as const;

interface FormValues {
    name: string;
    userGroupType: UserGroupType;
    communesUuids: string[];
    epcisUuids: string[];
    departmentsUuids: string[];
    regionsUuids: string[];
    objectTypeCategoriesUuids: string[];
    geoCustomZonesUuids: string[];
    featureFlags: FeatureFlag[];
}

const postForm = (values: FormValues, uuid?: string) => {
    if (uuid) {
        return api<ObjectType>(userGroupEndpoints.detail(uuid), { method: 'PATCH', body: values });
    }
    return api<ObjectType>(userGroupEndpoints.create, { method: 'POST', body: values });
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
    initialGeoSelectedValues?: GeoValues;
    categories?: ObjectTypeCategory[];
    geoCustomZones?: GeoCustomZone[];
    featureFlagOptions?: FeatureFlagOption[];
}

const Form: React.FC<FormProps> = ({
    uuid,
    initialValues,
    initialGeoSelectedValues,
    categories,
    geoCustomZones,
    featureFlagOptions,
}) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();

    // The form is uncontrolled (Mantine default), so mirror the geo selection here to react to it live.
    const [geoSelected, setGeoSelected] = useState<GeoValues>(
        initialGeoSelectedValues || { region: [], department: [], epci: [], commune: [] },
    );
    // One group => one collectivity level: once a level holds a selection, lock the
    // others. A legacy group already spanning several levels stays fully editable, so
    // the rule can never trap an existing selection behind a disabled field.
    const populatedTypes = [...COLLECTIVITY_TYPES_DISPLAYED].filter((type) => geoSelected[type].length);
    const disabledCollectivityTypes: Partial<Record<CollectivityType, string>> = {};
    if (populatedTypes.length === 1) {
        COLLECTIVITY_TYPES_DISPLAYED.forEach((type) => {
            if (type !== populatedTypes[0]) {
                disabledCollectivityTypes[type] = SINGLE_LEVEL_MESSAGE;
            }
        });
    }

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            name: isNotEmpty('Le nom du groupe est requis'),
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

    const label = uuid ? 'Modifier un groupe utilisateurs' : 'Ajouter un groupe utilisateurs';
    const pending = mutation.status === 'pending';
    const collectivityErrors = [
        ...new Set(
            COLLECTIVITY_ERROR_FIELDS.flatMap((field) => {
                const fieldError = form.errors[field];
                return fieldError ? [String(fieldError)] : [];
            }),
        ),
    ];

    return (
        <form noValidate onSubmit={form.onSubmit(handleSubmit)}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>

            {error ? (
                <Alert type="error" title="L’enregistrement a échoué" role="alert" className="fr-mb-3w">
                    {/* the collectivity fields show no error of their own: their message is given here */}
                    {collectivityErrors.map((message) => (
                        <p key={message}>{message}</p>
                    ))}
                    <p>Corrigez les champs signalés ci-dessous.</p>
                </Alert>
            ) : null}
            <Input withAsterisk label="Nom du groupe" {...form.getInputProps('name')} />
            <Select
                label="Type"
                withAsterisk
                options={userGroupTypes.map((type) => ({
                    value: type,
                    label: USER_GROUP_TYPES_NAMES_MAP[type],
                }))}
                {...form.getInputProps('userGroupType')}
            />

            <MultiSelect
                label="Thématiques"
                placeholder="Rechercher une thématique"
                options={(categories || []).map(({ name, uuid }) => ({
                    value: uuid,
                    label: name,
                }))}
                {...form.getInputProps('objectTypeCategoriesUuids')}
            />
            <MultiSelect
                label="Zones"
                placeholder="Rechercher une zone"
                // several zones of the same search in a row: the search stays after a pick
                keepSearchOnSelect
                options={(geoCustomZones || []).map(({ name, uuid }) => ({
                    value: uuid,
                    label: name,
                }))}
                {...form.getInputProps('geoCustomZonesUuids')}
            />
            {featureFlagOptions?.length ? (
                <>
                    <h2 className="fr-h5 fr-mt-5w fr-mb-2w">Fonctionnalités</h2>

                    {featureFlagOptions.map(({ value, label }) => (
                        <ToggleSwitch
                            key={value}
                            label={label}
                            checked={form.values.featureFlags.includes(value)}
                            onChange={(checked) =>
                                form.setFieldValue(
                                    'featureFlags',
                                    checked
                                        ? [...form.values.featureFlags, value]
                                        : form.values.featureFlags.filter((featureFlag) => featureFlag !== value),
                                )
                            }
                        />
                    ))}
                </>
            ) : null}

            <h2 className="fr-h5 fr-mt-5w fr-mb-2w">Collectivités accessibles par le groupe</h2>

            <Alert type="info" title="Droits d'accès" titleAs="p" className="fr-mb-3w">
                <p>
                    Un groupe peut être assigné à des départements, à des EPCI ou à des communes, mais à un seul de ces
                    niveaux à la fois.
                </p>
                <p>
                    Les droits d&apos;accès sont cumulatifs : ajouter un département donne accès à l&apos;ensemble de
                    ses communes, et ajouter un EPCI donne accès à l&apos;ensemble de ses communes membres.
                </p>
                <p>
                    Si le groupe ne doit accéder qu&apos;à certaines communes, sélectionnez uniquement ces communes sans
                    ajouter leur EPCI ni leur département.
                </p>
            </Alert>

            <GeoCollectivitiesMultiSelects
                form={form}
                codesPasteEnabled
                initialGeoSelectedValues={initialGeoSelectedValues}
                displayedCollectivityTypes={COLLECTIVITY_TYPES_DISPLAYED}
                disabledCollectivityTypes={disabledCollectivityTypes}
                onChange={setGeoSelected}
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
                    disabled={pending}
                    aria-busy={pending || undefined}
                    type="submit"
                    className={clsx('fr-btn fr-btn--icon-left', uuid ? 'fr-icon-save-line' : 'fr-icon-add-line')}
                >
                    {pending ? 'Enregistrement…' : label}
                </button>
            </AdminFormActions>
        </form>
    );
};

const EMPTY_FORM_VALUES: FormValues = {
    name: '',
    userGroupType: 'COLLECTIVITY',
    communesUuids: [],
    epcisUuids: [],
    departmentsUuids: [],
    regionsUuids: [],
    objectTypeCategoriesUuids: [],
    geoCustomZonesUuids: [],
    featureFlags: [],
};

const ComponentInner: React.FC = () => {
    const { uuid } = useParams();

    const fetchData = async () => {
        if (!uuid) {
            return;
        }

        const userGroup = await api<UserGroupDetail>(userGroupEndpoints.detail(uuid));
        const initialValues = {
            ...userGroup,
            communesUuids: userGroup.communes.map((commune) => commune.uuid),
            epcisUuids: userGroup.epcis.map((epci) => epci.uuid),
            departmentsUuids: userGroup.departments.map((department) => department.uuid),
            regionsUuids: userGroup.regions.map((region) => region.uuid),
            objectTypeCategoriesUuids: userGroup.objectTypeCategories.map(
                (objectTypeCategory) => objectTypeCategory.uuid,
            ),
            geoCustomZonesUuids: userGroup.geoCustomZones.map((geoCustomZone) => geoCustomZone.uuid),
            featureFlags: userGroup.featureFlags || [],
        };
        const initialGeoSelectedValues: GeoValues = {
            region: userGroup.regions.map((region) => geoZoneToGeoOption(region)),
            department: userGroup.departments.map((department) => geoZoneToGeoOption(department)),
            epci: userGroup.epcis.map((epci) => geoZoneToGeoOption(epci)),
            commune: userGroup.communes.map((commune) => geoZoneToGeoOption(commune)),
        };

        return { initialValues, initialGeoSelectedValues };
    };

    const { isLoading, error, data } = useQuery({
        queryKey: [usersEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    const fetchObjectTypeCategories = () => api<ObjectTypeCategory[]>(objectTypeCategoryEndpoints.list);

    const { data: categories, isLoading: categoriesLoading } = useQuery({
        queryKey: [objectTypeCategoryEndpoints.list],
        queryFn: () => fetchObjectTypeCategories(),
    });

    const fetchGeoCustomZones = () => api<GeoCustomZone[]>(customZoneEndpoints.list);

    const { data: geoCustomZones, isLoading: geoCustomZonesLoading } = useQuery({
        queryKey: [customZoneEndpoints.list],
        queryFn: () => fetchGeoCustomZones(),
    });

    const { data: featureFlagOptions } = useQuery({
        queryKey: [userGroupEndpoints.featureFlags],
        queryFn: () => api<FeatureFlagOption[]>(userGroupEndpoints.featureFlags),
    });

    // the tags of the selected themes and zones need their names: without them they would show uuids
    if (isLoading || categoriesLoading || geoCustomZonesLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="Le groupe n’a pas pu être chargé" role="alert">
                {error.message}
            </Alert>
        );
    }

    return (
        <Form
            uuid={uuid}
            initialValues={data?.initialValues || EMPTY_FORM_VALUES}
            initialGeoSelectedValues={data?.initialGeoSelectedValues}
            geoCustomZones={geoCustomZones}
            categories={categories}
            featureFlagOptions={featureFlagOptions}
        />
    );
};

const Component: React.FC = () => {
    return (
        <LayoutAdminForm title="Formulaire groupe utilisateur" backText="Liste des groupes" backUrl={BACK_URL}>
            <ComponentInner />
        </LayoutAdminForm>
    );
};

export default Component;
