import { detectionDataEndpoints, detectionEndpoints } from '@/api/endpoints';
import DetectionTilePreview from '@/components/DetectionDetail/DetectionTilePreview';
import { useDetectionTracking } from '@/components/DetectionDetail/tracking';
import ErrorCard from '@/components/ui/ErrorCard';
import InfoBubble from '@/components/ui/InfoBubble';
import InfoCard from '@/components/ui/InfoCard';
import {
    DetectionControlStatus,
    DetectionData,
    DetectionDetail,
    DetectionPrescriptionStatus,
    DetectionValidationStatus,
    DetectionValidationStatusChangeReason,
    DetectionWithTile,
    detectionControlStatuses,
    detectionValidationStatusesSelectable,
} from '@/models/detection';
import { DetectionObjectDetail } from '@/models/detection-object';
import { TileSet } from '@/models/tile-set';
import { useMap } from '@/store/slices/map';
import api, { ApiError } from '@/utils/api';
import {
    DETECTION_CONTROL_STATUSES_NAMES_MAP,
    DETECTION_VALIDATION_STATUSES_COLORS_MAP,
    DETECTION_VALIDATION_STATUSES_NAMES_MAP,
} from '@/utils/constants';
import { formatDateOnly } from '@/utils/format';
import { TRACKING_CATEGORIES, getErrorTrackingName } from '@/utils/tracking';
import { Button, Checkbox, LoadingOverlay, Loader as MantineLoader, Select, Text } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { UseFormReturnType, useForm } from '@mantine/form';
import { UseMutationResult, useMutation } from '@tanstack/react-query';
import { bbox } from '@turf/turf';
import clsx from 'clsx';
import { format, parse } from 'date-fns';
import { Polygon } from 'geojson';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface FormValues {
    detectionControlStatus: DetectionControlStatus;
    detectionValidationStatus: DetectionValidationStatus;
    detectionPrescriptionStatus: DetectionPrescriptionStatus | null;
    officialReportDate: Date | null;
    legitimateDate: Date | null;
    detectionValidationStatusChangeReason: DetectionValidationStatusChangeReason | null;
    authorizationIds: string[] | null;
}

interface RequestData
    extends Omit<FormValues, 'officialReportDate' | 'legitimateDate' | 'detectionValidationStatusChangeReason'> {
    officialReportDate?: string | null;
    legitimateDate?: string | null;
}

const postForm = async (
    values: FormValues,
    geometry?: Polygon,
    tileSetUuid?: string,
    detectionObjectUuid?: string,
    uuid?: string,
) => {
    let resValue: DetectionData;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { detectionValidationStatusChangeReason, ...valuesToPost } = values;
    const values_: RequestData = {
        ...valuesToPost,
        officialReportDate: values.officialReportDate ? format(values.officialReportDate, 'yyyy-MM-dd') : null,
        legitimateDate: values.legitimateDate ? format(values.legitimateDate, 'yyyy-MM-dd') : null,
    };

    if (values.detectionControlStatus !== 'OFFICIAL_REPORT_DRAWN_UP') {
        delete values_.officialReportDate;
    }

    if (values.detectionValidationStatus !== 'LEGITIMATE') {
        delete values_.legitimateDate;
    }

    if (uuid) {
        resValue = await api<DetectionData>(detectionDataEndpoints.detail(uuid), {
            method: 'PATCH',
            body: values_,
        });
    } else {
        const body = {
            detectionObjectUuid,
            tileSetUuid,
            geometry,
            detectionData: values_,
        };
        const response = await api<DetectionDetail>(detectionEndpoints.create, { method: 'POST', body });
        resValue = response.detectionData;
    }

    return {
        ...resValue,
        officialReportDate: resValue.officialReportDate ? new Date(resValue.officialReportDate) : null,
        legitimateDate: resValue.legitimateDate ? new Date(resValue.legitimateDate) : null,
    };
};

// A change the agent made, sent once the PATCH it triggers succeeds.
interface TrackedChange {
    action: string;
    name: string;
}

interface FormProps {
    detectionObjectUuid: string;
    prescriptionDurationYears: number | null;
    tileSetUuid?: string;
    tileSetYear: string;
    uuid?: string;
    geometry?: Polygon;
    initialValues: FormValues;
    disabled?: boolean;
    // the control plan's sheet: the validation status alone, the other statuses are the follow-up's
    validationOnly?: boolean;
}

const Form: React.FC<FormProps> = ({
    detectionObjectUuid,
    prescriptionDurationYears,
    tileSetUuid,
    tileSetYear,
    uuid,
    geometry,
    initialValues,
    disabled,
    validationOnly = false,
}) => {
    const [error, setError] = useState<ApiError>();
    const { eventEmitter } = useMap();
    const { trackEvent, trackEventOnce } = useDetectionTracking();
    // filled by the handlers, taken by the next save: the watchers below also save values the agent did not pick
    const pendingChangesRef = useRef<TrackedChange[]>([]);

    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
    });

    useEffect(() => {
        form.setValues(initialValues);
    }, [
        initialValues.detectionControlStatus,
        initialValues.detectionValidationStatus,
        initialValues.detectionPrescriptionStatus,
        initialValues.officialReportDate,
        initialValues.legitimateDate,
    ]);

    const mutation: UseMutationResult<FormValues, ApiError, FormValues, TrackedChange[]> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, geometry, tileSetUuid, detectionObjectUuid, uuid),
        onMutate: () => {
            const changes = pendingChangesRef.current;
            pendingChangesRef.current = [];
            return changes;
        },
        onSuccess: (_data, _values, changes) => {
            changes?.forEach(({ action, name }) => trackEvent(TRACKING_CATEGORIES.detection, action, name));

            // without a uuid, only the 'Créer l'objet' submit saves
            if (!uuid) {
                trackEvent(TRACKING_CATEGORIES.detection, 'Détection ajoutée', tileSetYear);
            }

            eventEmitter.emit('UPDATE_DETECTIONS');
            eventEmitter.emit('UPDATE_DETECTION_DETAIL');
        },
        onError: (error) => {
            trackEventOnce(
                TRACKING_CATEGORIES.detection,
                'Enregistrement échoué',
                `${uuid ? 'Statuts' : 'Création'} : ${getErrorTrackingName(error)}`,
            );
            console.error(error);
            setError(error);
            if (error.body) {
                // @ts-expect-error types do not match
                form.setErrors(error.body);
            }
        },
    });

    const submit = async () => {
        if (!uuid) {
            return;
        }

        const formValues = form.getValues();
        await handleSubmit(formValues);
    };
    form.watch('detectionControlStatus', submit);
    form.watch('detectionValidationStatus', submit);
    form.watch('detectionPrescriptionStatus', submit);
    form.watch('officialReportDate', submit);
    form.watch('legitimateDate', submit);

    const handleSubmit = (values: FormValues) => {
        mutation.mutate(values);
    };

    // only for a change of an existing detection: the watchers save it right away
    const stashChange = (action: string, from: string | null, to: string | null, name: string) => {
        if (uuid && to && from !== to) {
            pendingChangesRef.current.push({ action, name });
        }
    };

    const controlStatusInputProps = form.getInputProps('detectionControlStatus');

    return (
        <form onSubmit={form.onSubmit(handleSubmit)} className={classes.form}>
            {!uuid ? (
                <InfoCard title="Ajout d'un objet" withCloseButton={false}>
                    <p>Cet objet n&apos;exsite pas actuellement. Vous êtes sur le point de le créer.</p>
                    <Button mt="xs" type="submit" fullWidth disabled={disabled || mutation.status === 'pending'}>
                        Créer l&apos;objet
                    </Button>
                </InfoCard>
            ) : null}
            {error ? (
                <ErrorCard>
                    <p>Voir les indications ci-dessous pour plus d&apos;info</p>
                </ErrorCard>
            ) : null}

            {form.getValues().detectionValidationStatusChangeReason === 'SITADEL' ? (
                <InfoCard title="Statut verrouillé" withCloseButton={false}>
                    <p>
                        Cette détection a été validée par la base de données{' '}
                        <Link
                            target="_blank"
                            to="https://www.statistiques.developpement-durable.gouv.fr/traitement-des-donnees-relatives-aux-demandes-durbanisme-sitadel"
                        >
                            SITADEL
                        </Link>{' '}
                        et ne peut pas être modifiée manuellement.
                    </p>
                    {form.getValues().authorizationIds ? (
                        <p>
                            Numéros d&apos;autorisations de la parcelle :{' '}
                            <ul>
                                {form.getValues().authorizationIds?.map((authorizationId) => (
                                    <li key={authorizationId}>
                                        <b>{authorizationId}</b>
                                    </li>
                                ))}
                            </ul>
                        </p>
                    ) : null}
                </InfoCard>
            ) : null}

            <Text mt="md" className="input-label">
                Statut de validation{' '}
                <InfoBubble>
                    <>
                        <p>Aucune sélection: l&apos;objet n&apos;a pas été vérifié par un utilisateur</p>
                        <p>
                            Suspect: l&apos;objet est <b>bien présent</b> sur les images et est{' '}
                            <b>suspecté d&apos;être illégal</b>
                        </p>
                        <p>
                            Légitime: l&apos;objet est <b>bien présent</b> sur les images et <b>légal</b>
                        </p>
                        <p>
                            Invalidé: l&apos;objet est <b>absent</b> sur les images
                        </p>
                    </>
                </InfoBubble>
            </Text>
            <div
                className={clsx(classes['detection-validation-status-select-container'], {
                    [classes.disabled]:
                        disabled || form.getValues().detectionValidationStatusChangeReason === 'SITADEL',
                })}
            >
                {detectionValidationStatusesSelectable
                    .filter((status) => status !== 'DETECTED_NOT_VERIFIED')
                    .map((status) => (
                        <Button
                            variant={form.getValues().detectionValidationStatus === status ? 'filled' : 'outline'}
                            color={DETECTION_VALIDATION_STATUSES_COLORS_MAP[status]}
                            key={status}
                            disabled={mutation.status === 'pending'}
                            onClick={() => {
                                const currentStatus = form.getValues().detectionValidationStatus;
                                stashChange(
                                    'Statut de validation modifié',
                                    currentStatus,
                                    status,
                                    `${currentStatus} → ${status}`,
                                );
                                form.setFieldValue('detectionValidationStatus', status);
                            }}
                        >
                            {DETECTION_VALIDATION_STATUSES_NAMES_MAP[status]}
                        </Button>
                    ))}
            </div>
            {form.getValues().detectionValidationStatus === 'LEGITIMATE' ? (
                <DateInput
                    mt="md"
                    label="Date d'autorisation"
                    dateParser={(value: string) => parse(value, 'dd/MM/yyyy', new Date())}
                    valueFormat="DD/MM/YYYY"
                    placeholder="26/02/2023"
                    minDate={new Date(1980, 1, 1)}
                    description="Optionel"
                    clearable
                    disabled={
                        disabled ||
                        mutation.status === 'pending' ||
                        form.getValues().detectionValidationStatusChangeReason === 'SITADEL'
                    }
                    key={form.key('legitimateDate')}
                    {...form.getInputProps('legitimateDate')}
                />
            ) : null}

            {prescriptionDurationYears && !validationOnly ? (
                <Checkbox
                    mt="md"
                    label={`Prescrit (durée : ${prescriptionDurationYears} ans)`}
                    key={form.key('detectionPrescriptionStatus')}
                    disabled={disabled || mutation.status === 'pending'}
                    checked={form.getValues().detectionPrescriptionStatus === 'PRESCRIBED'}
                    onChange={(event) => {
                        const prescriptionStatus = event.currentTarget.checked ? 'PRESCRIBED' : 'NOT_PRESCRIBED';
                        stashChange(
                            'Prescription modifiée',
                            form.getValues().detectionPrescriptionStatus,
                            prescriptionStatus,
                            prescriptionStatus,
                        );
                        form.setFieldValue('detectionPrescriptionStatus', prescriptionStatus);
                    }}
                />
            ) : null}

            {validationOnly ? null : (
                <Select
                    allowDeselect={false}
                    mt="md"
                    label="Statut du contrôle"
                    data={detectionControlStatuses.map((status) => ({
                        value: status,
                        label: DETECTION_CONTROL_STATUSES_NAMES_MAP[status],
                    }))}
                    key={form.key('detectionControlStatus')}
                    disabled={disabled || mutation.status === 'pending'}
                    rightSection={mutation.status === 'pending' ? <MantineLoader size="xs" /> : null}
                    {...controlStatusInputProps}
                    onChange={(controlStatus) => {
                        const currentStatus = form.getValues().detectionControlStatus;
                        stashChange(
                            'Statut de contrôle modifié',
                            currentStatus,
                            controlStatus,
                            `${currentStatus} → ${controlStatus}`,
                        );
                        controlStatusInputProps.onChange(controlStatus);
                    }}
                />
            )}
            {form.getValues().detectionControlStatus === 'OFFICIAL_REPORT_DRAWN_UP' && !validationOnly ? (
                <DateInput
                    mt="md"
                    label="Date du PV"
                    dateParser={(value: string) => parse(value, 'dd/MM/yyyy', new Date())}
                    valueFormat="DD/MM/YYYY"
                    placeholder="26/02/2023"
                    // without it, a year being typed is saved as year 0002
                    minDate={new Date(1980, 1, 1)}
                    description="Optionel"
                    clearable
                    disabled={disabled || mutation.status === 'pending'}
                    key={form.key('officialReportDate')}
                    {...form.getInputProps('officialReportDate')}
                />
            ) : null}
        </form>
    );
};

const EMPTY_FORM_VALUES: FormValues = {
    detectionControlStatus: 'NOT_CONTROLLED',
    detectionValidationStatus: 'SUSPECT',
    detectionPrescriptionStatus: null,
    officialReportDate: null,
    legitimateDate: null,
    detectionValidationStatusChangeReason: null,
    authorizationIds: null,
};

interface ComponentProps {
    detectionObject: DetectionObjectDetail;
    // the control plan's sheets: no image source to pick, its years are in the history below
    compact?: boolean;
    // the control plan's sheet: see the form's
    validationOnly?: boolean;
    initialDetection: DetectionWithTile;
    detectionRefreshing: boolean;
    tileSetSelected: TileSet;
    setTileSetSelected: (tileSet: TileSet) => void;
}
const Component: React.FC<ComponentProps> = ({
    detectionObject,
    compact = false,
    validationOnly = false,
    tileSetSelected,
    setTileSetSelected,
    initialDetection,
    detectionRefreshing,
}) => {
    const [detectionSelected, setDetectionSelected] = useState<DetectionWithTile | undefined>(initialDetection);
    const { trackEvent } = useDetectionTracking();

    const previewBounds = useMemo(() => {
        const detection = detectionSelected || initialDetection;
        return bbox(detection.tile.geometry) as [number, number, number, number];
    }, [detectionObject.uuid, tileSetSelected.uuid, detectionSelected, initialDetection]);

    useEffect(() => {
        selectTileSet(tileSetSelected.uuid);
    }, [detectionObject.uuid]);

    useEffect(() => {
        selectDetection(tileSetSelected.uuid);
    }, [tileSetSelected, detectionObject]);

    const selectTileSet = (tileSetUuid: string) => {
        const tileSetPreview = detectionObject.tileSets.find(({ tileSet }) => tileSet.uuid === tileSetUuid);

        if (!tileSetPreview) {
            return;
        }

        setTileSetSelected(tileSetPreview.tileSet);
    };

    const selectDetection = (tileSetUuid: string) => {
        const detection = detectionObject.detections.find((detection) => detection.tileSet.uuid === tileSetUuid);

        setDetectionSelected(detection);
    };

    return (
        <div className={classes.container}>
            {/* the control plan's sheets: the image, its years in the history below, and the statuses */}
            {compact ? null : (
                <>
                    <h2 className={classes.title}>Editer ou rajouter une détection</h2>
                    <Select
                        allowDeselect={false}
                        label="Source d'image"
                        data={detectionObject.tileSets.map(({ tileSet }) => ({
                            value: tileSet.uuid,
                            label: `${tileSet.name} - ${formatDateOnly(tileSet.date)}`,
                        }))}
                        value={tileSetSelected.uuid}
                        onChange={(tileSetUuid) => {
                            const tileSetPreview = detectionObject.tileSets.find(
                                ({ tileSet }) => tileSet.uuid === tileSetUuid,
                            );

                            if (tileSetPreview && tileSetUuid !== tileSetSelected.uuid) {
                                trackEvent(
                                    TRACKING_CATEGORIES.detection,
                                    'Millésime sélectionné',
                                    `Liste : ${formatDateOnly(tileSetPreview.tileSet.date, 'yyyy')}`,
                                );
                            }

                            selectTileSet(String(tileSetUuid));
                        }}
                    />
                </>
            )}

            <div className={classes['detection-tile-preview-form-container']}>
                <LoadingOverlay visible={detectionRefreshing} zIndex={10000} overlayProps={{ radius: 'sm', blur: 2 }} />

                <div className={classes['detection-tile-preview-container']}>
                    <DetectionTilePreview
                        key={`${tileSetSelected.uuid}-${detectionObject.uuid}-${detectionSelected?.uuid}`}
                        controlsDisplayed={compact ? undefined : ['ZOOM']}
                        interactive={compact}
                        bounds={previewBounds}
                        geometries={[
                            {
                                geometry: detectionSelected?.geometry || initialDetection.geometry,
                                color: detectionObject.objectType.color,
                            },
                        ]}
                        strokedLine={!detectionSelected}
                        tileSet={tileSetSelected}
                        displayName={false}
                        reuseMaps={false}
                        classNames={
                            compact
                                ? {
                                      wrapper: classes['large-preview-wrapper'],
                                      main: classes['large-preview'],
                                      inner: classes['large-preview-inner'],
                                  }
                                : {
                                      inner: 'detection-tile-preview-detail-container',
                                      main: 'detection-tile-preview-detail',
                                  }
                        }
                    />
                </div>

                <Form
                    validationOnly={validationOnly}
                    key={detectionSelected?.uuid || tileSetSelected.uuid}
                    detectionObjectUuid={detectionObject.uuid}
                    prescriptionDurationYears={detectionObject.objectType.prescriptionDurationYears}
                    uuid={detectionSelected?.detectionData.uuid}
                    initialValues={
                        detectionSelected
                            ? {
                                  detectionControlStatus: detectionSelected.detectionData.detectionControlStatus,
                                  detectionValidationStatus: detectionSelected.detectionData.detectionValidationStatus,
                                  detectionPrescriptionStatus:
                                      detectionSelected.detectionData.detectionPrescriptionStatus,
                                  officialReportDate: detectionSelected.detectionData.officialReportDate
                                      ? new Date(detectionSelected.detectionData.officialReportDate)
                                      : null,
                                  legitimateDate: detectionSelected.detectionData.legitimateDate
                                      ? new Date(detectionSelected.detectionData.legitimateDate)
                                      : null,
                                  detectionValidationStatusChangeReason:
                                      detectionSelected.detectionData.detectionValidationStatusChangeReason,
                                  authorizationIds: detectionSelected.detectionData.authorizationIds,
                              }
                            : EMPTY_FORM_VALUES
                    }
                    disabled={!detectionObject.userGroupRights.includes('WRITE')}
                    geometry={initialDetection.geometry}
                    tileSetUuid={tileSetSelected.uuid}
                    tileSetYear={formatDateOnly(tileSetSelected.date, 'yyyy')}
                />
            </div>
        </div>
    );
};

export default Component;
