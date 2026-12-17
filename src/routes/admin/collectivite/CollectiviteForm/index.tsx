import React, { useState } from 'react';

import { detectionTypeOverlapReportEndpoints, getGeoDetailEndpoint } from '@/api/endpoints';
import Map from '@/components/Map';
import AdminFormActions from '@/components/admin/AdminFormActions';
import DetectionTypeOverlapReportTable from '@/components/admin/DetectionTypeOverlapReport';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import Alert from '@/components/dsfr/Alert';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { Paginated } from '@/models/data';
import { DetectionTypeOverlapReport } from '@/models/detection-type-overlap-report';
import { CollectivityType, GeoCollectivity, GeoCollectivityDetail, collectivityTypes } from '@/models/geo/_common';
import { MapTileSetLayer } from '@/models/map-layer';
import api, { ApiError } from '@/utils/api';
import { COLLECTIVITY_TYPES_NAMES_MAP, TILES_URL_FALLBACK } from '@/utils/constants';
import { UseFormReturnType, isNotEmpty, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import { formatISO } from 'date-fns';
import { Geometry } from 'geojson';
import { Link, useNavigate, useParams } from 'react-router-dom';

import classes from './index.module.scss';

const COLLECTIVITY_TYPE_CODE_NAME_MAP: {
    [collectivityType in CollectivityType]: string;
} = {
    region: 'Code ISO',
    department: 'Code INSEE',
    epci: 'Code SIREN',
    commune: 'Code INSEE',
} as const;

interface MapPreviewProps {
    name: string;
    geometry: Geometry;
}

const MapPreview: React.FC<MapPreviewProps> = ({ name, geometry }) => {
    const fakeDate = formatISO(new Date());
    const layers: MapTileSetLayer[] = [
        {
            displayed: true,
            tileSet: {
                createdAt: fakeDate,
                updatedAt: fakeDate,
                uuid: 'fake-uuid',
                date: fakeDate,
                name: name,
                url: TILES_URL_FALLBACK,
                tileSetStatus: 'VISIBLE',
                tileSetScheme: 'xyz',
                tileSetType: 'BACKGROUND',
                minZoom: null,
                maxZoom: null,
                monochrome: false,
                shownInLayersPanel: true,
                // the map outlines this area and frames the preview on it
                geometryBbox: geometry,
            },
        },
    ];

    return (
        <section className={classes.section}>
            <h2 className="fr-h5">Aperçu des limites</h2>
            <div className={classes['map-preview-content']}>
                <Map
                    displayDetections={false}
                    layers={layers}
                    displayLayersGeometry={true}
                    boundLayers={false}
                    fitBoundsFirstLayer={true}
                />
            </div>
        </section>
    );
};

const OverlapReport: React.FC<{ geoZoneUuid: string }> = ({ geoZoneUuid }) => {
    const { isLoading, error, data } = useQuery({
        queryKey: [detectionTypeOverlapReportEndpoints.list, geoZoneUuid],
        queryFn: ({ signal }) =>
            api<Paginated<DetectionTypeOverlapReport>>(detectionTypeOverlapReportEndpoints.list, {
                params: { geoZoneUuid, limit: 1 },
                signal,
            }),
    });

    let body: React.ReactNode;
    if (isLoading) {
        body = <Loader block />;
    } else if (error) {
        body = (
            <Alert type="error" title="Le rapport n’a pas pu être chargé" role="alert">
                {error.message}
            </Alert>
        );
    } else if (!data?.results.length) {
        body = (
            <p className={classes.empty}>
                Aucun rapport : il est calculé à la fin de chaque import de détections ou de zones à enjeux de la
                collectivité.
            </p>
        );
    } else {
        body = <DetectionTypeOverlapReportTable report={data.results[0]} />;
    }

    return (
        <section className={classes.section}>
            <h2 className="fr-h5">Superpositions de types</h2>
            {body}
        </section>
    );
};

interface FormValues {
    name: string;
    code: string;
}

const postForm = (values: FormValues, collectivityType: CollectivityType, uuid: string) =>
    api<GeoCollectivity>(getGeoDetailEndpoint(collectivityType, uuid), {
        method: 'PATCH',
        body: { name: values.name },
    });

interface FormProps {
    uuid: string;
    initialValues: FormValues;
    collectivityType: CollectivityType;
    geometry: Geometry;
    backUrl: string;
}

const Form: React.FC<FormProps> = ({ uuid, initialValues, collectivityType, geometry, backUrl }) => {
    const [error, setError] = useState<ApiError>();
    const [mapPreviewShowed, setMapPreviewShowed] = useState(false);
    const { navigate, buildPath } = useFilterNavigation();

    const form: UseFormReturnType<FormValues> = useForm({
        mode: 'uncontrolled',
        initialValues,
        validate: {
            name: isNotEmpty("Le nom d'affichage de la collectivité est requis"),
        },
    });

    const mutation: UseMutationResult<GeoCollectivity, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, collectivityType, uuid),
        onSuccess: () => {
            form.resetDirty();
            navigate(backUrl);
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

    return (
        <form onSubmit={form.onSubmit(handleSubmit)}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <h1 className="fr-h3 fr-mb-4w">Modifier {COLLECTIVITY_TYPES_NAMES_MAP[collectivityType]}</h1>
            {error ? (
                <Alert type="error" title="L’enregistrement a échoué" role="alert" className="fr-mb-3w">
                    <p>Corrigez les champs signalés ci-dessous.</p>
                </Alert>
            ) : null}
            <Input
                withAsterisk
                label="Nom de la collectivité"
                placeholder="Ma collectivité"
                key={form.key('name')}
                {...form.getInputProps('name')}
            />
            <Input
                withAsterisk
                label={COLLECTIVITY_TYPE_CODE_NAME_MAP[collectivityType]}
                placeholder="12345"
                disabled
                key={form.key('code')}
                {...form.getInputProps('code')}
            />

            {mapPreviewShowed ? (
                <MapPreview name={form.getValues().name} geometry={geometry} />
            ) : (
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-map-pin-2-line"
                    onClick={() => setMapPreviewShowed(true)}
                >
                    Voir l&apos;aperçu (carte)
                </button>
            )}

            <AdminFormActions>
                <Link className="fr-btn fr-btn--secondary" to={buildPath(backUrl)}>
                    Annuler
                </Link>
                <button
                    className="fr-btn fr-btn--icon-left fr-icon-save-line"
                    type="submit"
                    disabled={mutation.status === 'pending'}
                    aria-busy={mutation.status === 'pending' || undefined}
                >
                    {mutation.status === 'pending'
                        ? 'Enregistrement…'
                        : `Modifier ${COLLECTIVITY_TYPES_NAMES_MAP[collectivityType]}`}
                </button>
            </AdminFormActions>
        </form>
    );
};

interface ComponentInnerProps {
    collectivityType: CollectivityType;
    uuid: string;
    backUrl: string;
}

const ComponentInner: React.FC<ComponentInnerProps> = ({ collectivityType, uuid, backUrl }) => {
    const fetchData = () => api<GeoCollectivityDetail>(getGeoDetailEndpoint(collectivityType, uuid));

    const {
        isLoading,
        error,
        data: initialValues,
    } = useQuery({
        queryKey: [getGeoDetailEndpoint(collectivityType, String(uuid))],
        queryFn: () => fetchData(),
    });

    if (isLoading || !initialValues) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="La collectivité n’a pas pu être chargée" role="alert">
                {error.message}
            </Alert>
        );
    }

    return (
        <>
            <Form
                uuid={uuid}
                initialValues={initialValues}
                collectivityType={collectivityType}
                backUrl={backUrl}
                geometry={initialValues.geometry}
            />
            <OverlapReport geoZoneUuid={uuid} />
        </>
    );
};

const Component: React.FC = () => {
    const { collectivityType, uuid } = useParams();
    const navigate = useNavigate();

    // @ts-expect-error types do not match
    if (!collectivityType || !collectivityTypes.includes(collectivityType) || !uuid) {
        navigate('/admin/collectivites');
        return;
    }

    const backUrl = `/admin/collectivites?tab=${collectivityType}`;

    return (
        <LayoutAdminForm title="Formulaire collectivité" backText="Liste des collectivités" backUrl={backUrl}>
            <ComponentInner collectivityType={collectivityType as CollectivityType} uuid={uuid} backUrl={backUrl} />
        </LayoutAdminForm>
    );
};

export default Component;
