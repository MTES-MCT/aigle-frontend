import React, { useEffect, useRef, useState } from 'react';

import { tileSetEndpoints } from '@/api/endpoints';
import GeoCollectivitiesMultiSelects from '@/components/FormFields/GeoCollectivitiesMultiSelects';
import Map from '@/components/Map';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Accordion from '@/components/dsfr/Accordion';
import Alert from '@/components/dsfr/Alert';
import Checkbox from '@/components/dsfr/Checkbox';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import NumberInput from '@/components/dsfr/NumberInput';
import Select from '@/components/dsfr/Select';
import Tooltip from '@/components/dsfr/Tooltip';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { MapTileSetLayer } from '@/models/map-layer';
import {
    TileSet,
    TileSetDetailWithGeometry,
    TileSetScheme,
    TileSetStatus,
    TileSetType,
    tileSetSchemes,
    tileSetStatuses,
    tileSetTypes,
} from '@/models/tile-set';
import { User } from '@/models/user';
import { useAuth } from '@/store/slices/auth';
import { useObjectsFilter } from '@/store/slices/objects-filter';
import api, { ApiError } from '@/utils/api';
import { TILE_SET_STATUSES_NAMES_MAP, TILE_SET_TYPES_NAMES_MAP } from '@/utils/constants';
import { GeoValues, geoZoneToGeoOption } from '@/utils/geojson';
import { UseFormReturnType, isNotEmpty, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import { format, formatISO, parse } from 'date-fns';
import { Geometry } from 'geojson';
import { Link, useParams } from 'react-router-dom';
import classes from './index.module.scss';

const BACK_URL = '/admin/tile-sets';
const FORM_FIELD_NAMES = [
    'name',
    'url',
    'tileSetStatus',
    'tileSetScheme',
    'tileSetType',
    'monochrome',
    'shownInLayersPanel',
    'minZoom',
    'maxZoom',
    'communesUuids',
    'epcisUuids',
    'departmentsUuids',
    'regionsUuids',
    'date',
    'years',
] as const;

interface MapPreviewProps {
    url?: string;
    type: TileSetType;
    scheme: TileSetScheme;
    name: string;
    monochrome: boolean;
    geometry?: Geometry;
    uuid?: string;
}

const MapPreview: React.FC<MapPreviewProps> = ({ url, scheme, name, type, monochrome, geometry, uuid }) => {
    const fakeDateTime = formatISO(new Date());
    const fakeDate = format(new Date(), 'yyyy-MM-dd');
    const layers: MapTileSetLayer[] = [
        {
            displayed: true,
            tileSet: {
                createdAt: fakeDateTime,
                updatedAt: fakeDateTime,
                uuid: uuid || 'fake-uuid',
                minZoom: null,
                maxZoom: null,
                date: fakeDate,
                name: name,
                monochrome,
                shownInLayersPanel: true,
                url: url || '',
                tileSetStatus: 'VISIBLE',
                tileSetScheme: scheme,
                tileSetType: type,
                // the map outlines this area and frames the preview on it
                geometryBbox: geometry,
            },
        },
    ];

    return (
        <section className={classes['map-preview-container']}>
            <h2 className="fr-h5 fr-mb-2w">Aperçu du fond de carte</h2>
            <Alert type="info" small className="fr-mb-2w">
                <p>
                    Le carré autour de la zone de limite définit la zone dans laquelle les tuiles seront chargées pour
                    l&apos;affichage de la carte.{' '}
                    {uuid
                        ? 'Les détections associées à ce fond de carte sont affichées.'
                        : 'Enregistrez ce fond de carte et revenez sur cette page pour voir les détections associées.'}
                </p>
            </Alert>
            <div>
                {url ? (
                    <div className={classes['map-preview-content']}>
                        <Map
                            displayTileSetControls={false}
                            displayDrawControl={false}
                            displayDetections={true}
                            layers={layers}
                            displayLayersGeometry={true}
                            boundLayers={false}
                            fitBoundsFirstLayer={true}
                            skipProcessDetections={true}
                            displayLayersSelection={false}
                        />
                    </div>
                ) : (
                    <p className={classes.placeholder}>
                        L&apos;aperçu du fond de carte apparaîtra ici quand une URL valide sera renseignée.
                    </p>
                )}
            </div>
        </section>
    );
};
interface FormValues {
    name: string;
    url: string;
    tileSetStatus: TileSetStatus;
    tileSetScheme: TileSetScheme;
    tileSetType: TileSetType;
    monochrome: boolean;
    shownInLayersPanel: boolean;
    minZoom: number | null;
    maxZoom: number | null;
    communesUuids: string[];
    epcisUuids: string[];
    departmentsUuids: string[];
    regionsUuids: string[];
    date?: Date;
    years?: string;
}

const postForm = (values: FormValues, uuid?: string, multipleYearMode?: boolean) => {
    const body = {
        ...values,
        date: values.date ? format(values.date, 'yyyy-MM-dd') : undefined,
    };

    if (uuid) {
        return api<TileSet>(tileSetEndpoints.detail(uuid), { method: 'PATCH', body });
    }

    if (multipleYearMode) {
        return api<TileSet[]>(tileSetEndpoints.bulkCreate, { method: 'POST', body });
    }

    return api<TileSet>(tileSetEndpoints.create, { method: 'POST', body });
};

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
    initialGeoSelectedValues?: GeoValues;
    geometry?: Geometry;
    userMe: User;
}

const Form: React.FC<FormProps> = ({ uuid, initialValues, initialGeoSelectedValues, geometry, userMe }) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();
    const shouldNavigateRef = useRef(true);
    const [mapPreviewProps, setMapPreviewProps] = useState<MapPreviewProps>({
        uuid,
        url: initialValues.url,
        scheme: initialValues.tileSetScheme,
        name: initialValues.name,
        type: initialValues.tileSetType,
        monochrome: initialValues.monochrome,
    });
    const [mapPreviewShowed, setMapPreviewShowed] = useState(false);
    const [multipleYearMode, setMultipleYearMode] = useState(!uuid);
    const [advancedExpanded, setAdvancedExpanded] = useState(false);

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            name: (value) => {
                if (!value) {
                    return 'Le nom du type est requis';
                }
                if (multipleYearMode && !value.includes('{year}')) {
                    return 'Le nom doit contenir {year} (ex: "Mon TileSet {year}")';
                }
                return null;
            },
            url: (value) => {
                try {
                    new URL(value);

                    if (
                        (!value.includes('{x}') || !value.includes('{y}') || !value.includes('{z}')) &&
                        !value.includes('{bbox-epsg-3857}')
                    ) {
                        return "L'url doit contenir {x}, {y} et {z} si c'est un raster xyz OU {bbox-epsg-3857} pour un WMS";
                    }

                    if (multipleYearMode && !value.includes('{year}')) {
                        return "L'URL doit contenir {year} (ex: 'https://tiles.example.com/{year}/{z}/{x}/{y}.png')";
                    }

                    return null;
                } catch {
                    return "Le format de l'url est invalide";
                }
            },
            tileSetStatus: isNotEmpty('Le statut du fond de carte est requis'),
            tileSetScheme: isNotEmpty('Le scheme du fond de carte est requis'),
            tileSetType: isNotEmpty('Le type du fond de carte est requis'),
            maxZoom: (value) => {
                if (value === null || value === undefined) {
                    return null;
                }

                if (value <= 0) {
                    return 'Le niveau zoom max doit être positif';
                }

                const minZoom = form.getValues().minZoom;

                if (minZoom && value <= minZoom) {
                    return 'Le niveau de zoom max doit être supérieur au niveau de zoom min';
                }

                return null;
            },
            years: (value) => {
                if (!multipleYearMode) {
                    return null;
                }
                if (!value) {
                    return 'Les années sont requises';
                }
                if (!/^\d{4}(,\d{4})*$/.test(value)) {
                    return "Le format doit être 'yyyy1,yyyy2,yyyy3' (ex: '2023,2024,2025')";
                }
                return null;
            },
            date: (value) => {
                if (multipleYearMode) {
                    return null;
                }
                if (!value) {
                    return 'La date du fond de carte est requise';
                }
                return null;
            },
            minZoom: (value) => {
                if (value === null || value === undefined) {
                    return null;
                }

                if (value <= 0) {
                    return 'Le niveau zoom min doit être positif';
                }

                const maxZoom = form.getValues().maxZoom;

                if (maxZoom && value >= maxZoom) {
                    return 'Le niveau de zoom min doit être inférieu au niveau de zoom max';
                }

                return null;
            },
        },
        validateInputOnChange: ['url'],
    });
    form.watch('url', ({ value }) =>
        setMapPreviewProps((prev) => ({
            ...prev,
            url: form.isValid('url') ? value : undefined,
        })),
    );
    form.watch('date', ({ value }) => {
        if (value) {
            const year = value.getFullYear().toString();
            if (year.length !== 4) {
                return;
            }
            const currentName = form.getValues().name;

            if (!currentName) {
                form.setFieldValue('name', year);
            } else if (/\d{4}/.test(currentName)) {
                form.setFieldValue('name', currentName.replace(/\d{4}/, year));
            } else {
                form.setFieldValue('name', `${currentName} ${year}`);
            }
        }
    });
    form.watch('name', ({ value }) =>
        setMapPreviewProps((prev) => ({
            ...prev,
            name: value,
        })),
    );
    form.watch('tileSetScheme', ({ value }) =>
        setMapPreviewProps((prev) => ({
            ...prev,
            scheme: value,
        })),
    );
    form.watch('tileSetType', ({ value }) =>
        setMapPreviewProps((prev) => ({
            ...prev,
            type: value,
        })),
    );
    form.watch('monochrome', ({ value }) =>
        setMapPreviewProps((prev) => ({
            ...prev,
            monochrome: value,
        })),
    );

    const mutation: UseMutationResult<TileSet | TileSet[], ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid, multipleYearMode),
        onSuccess: () => {
            form.resetDirty();
            if (shouldNavigateRef.current) {
                navigate(BACK_URL);
            }
        },
        onError: (error) => {
            setError(error);
            if (error.body) {
                // @ts-expect-error types do not match
                form.setErrors(error.body);
            }
        },
    });

    const handleSubmit = (values: FormValues, shouldNavigate: boolean = true) => {
        shouldNavigateRef.current = shouldNavigate;
        mutation.mutate(values);
    };

    const label = uuid ? 'Modifier un fond de carte' : 'Ajouter un fond de carte';

    const pending = mutation.status === 'pending';
    const dateValue = form.values.date;
    // the API puts « at least one zone » on the four zone fields, which the pickers do not show
    const zonesError =
        form.errors.communesUuids ?? form.errors.epcisUuids ?? form.errors.departmentsUuids ?? form.errors.regionsUuids;

    return (
        <form onSubmit={form.onSubmit(handleSubmit)}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}

            {!uuid && (
                <Checkbox
                    checked={multipleYearMode}
                    onChange={setMultipleYearMode}
                    label="Ajouter plusieurs années"
                    hint="Crée un fond de carte par année, nom et URL construits avec {year}"
                    className="fr-mb-3w"
                />
            )}

            {multipleYearMode ? (
                <Input
                    withAsterisk
                    label="Années (séparées par des virgules)"
                    placeholder="2018,2021,2024"
                    {...form.getInputProps('years')}
                />
            ) : (
                <Input
                    withAsterisk
                    type="date"
                    label="Date du fond de carte"
                    hint="La date est utilisée pour l'ordre d'affichage sur la carte"
                    inputClassName={classes.date}
                    // the form keeps a local-midnight Date, as the former date picker did
                    value={dateValue ? format(dateValue, 'yyyy-MM-dd') : ''}
                    onChange={(event) => {
                        const value = event.currentTarget.value;
                        const date = value ? parse(value, 'yyyy-MM-dd', new Date()) : null;
                        form.setFieldValue('date', date && !isNaN(date.getTime()) ? date : undefined);
                    }}
                    onBlur={() => form.validateField('date')}
                    error={form.errors.date}
                />
            )}

            {userMe.userRole === 'SUPER_ADMIN' ? (
                <section className={classes.zones} aria-labelledby="tile-set-zones-title">
                    <h2 id="tile-set-zones-title" className="fr-h6 fr-mb-2w">
                        Zones géographiques
                    </h2>
                    {zonesError ? (
                        <p className="fr-message fr-message--error fr-mb-2w" role="alert">
                            {zonesError}
                        </p>
                    ) : null}
                    <GeoCollectivitiesMultiSelects
                        form={form}
                        codesPasteEnabled
                        initialGeoSelectedValues={initialGeoSelectedValues}
                        onChange={(geoSelectedValues: GeoValues) => {
                            const collectivitiesNames = [
                                ...geoSelectedValues.commune.map((commune) => commune.label),
                                ...geoSelectedValues.epci.map((epci) => epci.label),
                                ...geoSelectedValues.department.map((department) => department.label),
                                ...geoSelectedValues.region.map((region) => region.label),
                            ];

                            if (collectivitiesNames.length !== 1) {
                                return;
                            }

                            const collectivityName = collectivitiesNames[0].replace(/\s*\([^)]*\)/, '').trim();
                            const currentName = form.getValues().name.trim();

                            const onlyYearMatch = currentName.match(/^\d{4}$/);

                            if (onlyYearMatch) {
                                form.setFieldValue('name', `${collectivityName} ${currentName}`);
                            } else if (!currentName) {
                                form.setFieldValue('name', collectivityName);
                            } else if (/\d{4}/.test(currentName)) {
                                const yearMatch = currentName.match(/\d{4}/);
                                if (yearMatch) {
                                    form.setFieldValue('name', `${collectivityName} ${yearMatch[0]}`);
                                }
                            }
                        }}
                    />
                </section>
            ) : null}

            <Input
                withAsterisk
                label="Nom du fond de carte"
                placeholder={multipleYearMode ? 'Mon fond de carte {year}' : 'Mon fond de carte'}
                hint={multipleYearMode ? 'Doit contenir {year} pour différencier les noms' : undefined}
                {...form.getInputProps('name')}
            />
            <Input
                withAsterisk
                label="URL du fond de carte"
                placeholder={
                    multipleYearMode
                        ? 'https://tile.example.com/{year}/{z}/{x}/{y}.png'
                        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
                }
                hint={
                    multipleYearMode
                        ? 'Doit contenir {year} et {x}, {y}, {z} pour les coordonnées des tuiles'
                        : 'Doit contenir {x}, {y} et {z} pour les coordonnées des tuiles'
                }
                type="url"
                {...form.getInputProps('url')}
            />

            <Accordion title="Paramètres avancés" expanded={advancedExpanded} onToggle={setAdvancedExpanded} flush>
                <div className={classes.advanced}>
                    <Select
                        label="Statut"
                        withAsterisk
                        options={tileSetStatuses.map((status) => ({
                            value: status,
                            label: TILE_SET_STATUSES_NAMES_MAP[status],
                        }))}
                        {...form.getInputProps('tileSetStatus')}
                    />
                    <Select
                        label="Scheme"
                        withAsterisk
                        options={tileSetSchemes.map((scheme) => ({
                            value: scheme,
                            label: scheme,
                        }))}
                        {...form.getInputProps('tileSetScheme')}
                    />
                    <Select
                        label="Type"
                        withAsterisk
                        options={tileSetTypes.map((type) => ({
                            value: type,
                            label: TILE_SET_TYPES_NAMES_MAP[type],
                        }))}
                        {...form.getInputProps('tileSetType')}
                    />
                    <NumberInput
                        label="Zoom minimum d'affichage"
                        placeholder="15"
                        min={0}
                        {...form.getInputProps('minZoom')}
                    />
                    <NumberInput
                        label="Zoom maximum d'affichage"
                        placeholder="19"
                        min={0}
                        {...form.getInputProps('maxZoom')}
                    />
                </div>
                <Checkbox
                    checked={form.values.monochrome}
                    label="Monochrome"
                    onChange={(checked) => form.setFieldValue('monochrome', checked)}
                    className="fr-mb-2w"
                />
                {form.values.tileSetType !== 'BACKGROUND' ? (
                    <Checkbox
                        checked={form.values.shownInLayersPanel}
                        label="Afficher dans le panneau « Couches »"
                        hint="Décoché, ce fond de carte n'apparaît pas dans le panneau « Couches » et les agents ne peuvent pas le masquer : il reste affiché en permanence si son statut est « visible », jamais s'il est « caché par défaut »."
                        onChange={(checked) => form.setFieldValue('shownInLayersPanel', checked)}
                    />
                ) : null}
            </Accordion>

            {mapPreviewShowed ? (
                <MapPreview {...mapPreviewProps} geometry={geometry} key={mapPreviewProps.scheme} />
            ) : (
                <button
                    type="button"
                    className={`fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-map-pin-2-line ${classes['preview-button']}`}
                    onClick={() => setMapPreviewShowed(true)}
                >
                    Voir l&apos;aperçu (carte)
                </button>
            )}

            <AdminFormActions>
                <Link
                    className="fr-btn fr-btn--secondary"
                    to={buildPath(BACK_URL)}
                    aria-disabled={pending || undefined}
                >
                    Annuler
                </Link>

                {!uuid ? (
                    <Tooltip label="Ajouter le fond de carte sans réinitialiser le formulaire">
                        <button
                            type="button"
                            className="fr-btn fr-btn--secondary"
                            disabled={pending}
                            aria-busy={pending || undefined}
                            onClick={() => {
                                form.onSubmit((values) => handleSubmit(values, false))();
                            }}
                        >
                            Ajouter et rester
                        </button>
                    </Tooltip>
                ) : null}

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
    url: '',
    tileSetStatus: 'VISIBLE',
    tileSetScheme: 'xyz',
    tileSetType: 'BACKGROUND',
    monochrome: false,
    shownInLayersPanel: true,
    minZoom: 15,
    maxZoom: 22,
    date: undefined,
    years: '',
    communesUuids: [],
    epcisUuids: [],
    departmentsUuids: [],
    regionsUuids: [],
};

const ComponentInner: React.FC = () => {
    const { uuid } = useParams();
    const { updateObjectsFilter } = useObjectsFilter();
    const { userMe } = useAuth();

    useEffect(() => {
        updateObjectsFilter({
            objectTypesUuids: [],
            detectionValidationStatuses: [],
            detectionControlStatuses: [],
            score: 0,
            prescripted: null,
            customZonesUuids: [],
            interfaceDrawn: 'ALL',
            controlPlan: false,
        });
    }, []);

    const fetchData = async () => {
        if (!uuid) {
            return;
        }

        const data = await api<TileSetDetailWithGeometry>(tileSetEndpoints.detail(uuid));
        const initialValues: FormValues = {
            ...data,
            date: parse(data.date, 'yyyy-MM-dd', new Date()),
            communesUuids: data.communes.map((commune) => commune.uuid),
            epcisUuids: data.epcis.map((epci) => epci.uuid),
            departmentsUuids: data.departments.map((department) => department.uuid),
            regionsUuids: data.regions.map((region) => region.uuid),
        };
        const initialGeoSelectedValues: GeoValues = {
            region: data.regions.map((region) => geoZoneToGeoOption(region)),
            department: data.departments.map((department) => geoZoneToGeoOption(department)),
            epci: data.epcis.map((epci) => geoZoneToGeoOption(epci)),
            commune: data.communes.map((commune) => geoZoneToGeoOption(commune)),
        };

        return { initialValues, initialGeoSelectedValues, geometry: data.geometry };
    };

    const { isLoading, error, data } = useQuery({
        queryKey: [tileSetEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    if (isLoading || !userMe) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="Le fond de carte n'a pas pu être chargé">
                {error.message}
            </Alert>
        );
    }

    return (
        <Form
            uuid={uuid}
            initialValues={data?.initialValues || EMPTY_FORM_VALUES}
            initialGeoSelectedValues={data?.initialGeoSelectedValues}
            geometry={data?.geometry}
            userMe={userMe}
        />
    );
};

const Component: React.FC = () => {
    return (
        <LayoutAdminForm title="Formulaire fond de carte" backText="Liste des fonds de carte" backUrl={BACK_URL}>
            <ComponentInner />
        </LayoutAdminForm>
    );
};

export default Component;
