import { DetectionWithTile } from '@/models/detection';
import { ObjectsFilter } from '@/models/detection-filter';
import { DetectionObjectDetail } from '@/models/detection-object';
import cloneDeep from 'lodash/cloneDeep';

export const getFiltersToMakeVisible = (
    currentObjectsFilters: ObjectsFilter,
    invisibleDetectionObject: DetectionObjectDetail,
    invisibleDetection: DetectionWithTile,
): ObjectsFilter => {
    const objectFiltersUpdated = cloneDeep(currentObjectsFilters);

    if (
        currentObjectsFilters.objectTypesUuids.length &&
        !currentObjectsFilters.objectTypesUuids.includes(invisibleDetectionObject.objectType.uuid)
    ) {
        objectFiltersUpdated.objectTypesUuids.push(invisibleDetectionObject.objectType.uuid);
    }

    if (
        currentObjectsFilters.detectionValidationStatuses.length &&
        !currentObjectsFilters.detectionValidationStatuses.includes(
            invisibleDetection.detectionData.detectionValidationStatus,
        )
    ) {
        objectFiltersUpdated.detectionValidationStatuses.push(
            invisibleDetection.detectionData.detectionValidationStatus,
        );
    }

    if (
        currentObjectsFilters.detectionControlStatuses.length &&
        !currentObjectsFilters.detectionControlStatuses.includes(
            invisibleDetection.detectionData.detectionControlStatus,
        )
    ) {
        objectFiltersUpdated.detectionControlStatuses.push(invisibleDetection.detectionData.detectionControlStatus);
    }

    // we do not update score as it's bypassed when object is set to force visible

    // the map counts an object of a commune analysed once among the known ones
    const evolution = invisibleDetectionObject.evolution?.status ?? 'KNOWN';
    if (currentObjectsFilters.evolutions && !currentObjectsFilters.evolutions.includes(evolution)) {
        objectFiltersUpdated.evolutions = [...currentObjectsFilters.evolutions, evolution];
    }

    // An object « À contrôler » always passes the filter of all the plans; any other may lie outside them
    // (whether its parcel is planned is unknown here), and any object outside the one plan picked: the
    // filter is dropped for it.
    if (
        currentObjectsFilters.controlPlan &&
        (currentObjectsFilters.controlPlanUuid ||
            invisibleDetection.detectionData.detectionControlStatus !== 'TO_CONTROL')
    ) {
        objectFiltersUpdated.controlPlan = false;
        objectFiltersUpdated.controlPlanUuid = null;
    }

    if (
        (invisibleDetection.detectionData.detectionPrescriptionStatus === 'NOT_PRESCRIBED' &&
            currentObjectsFilters.prescripted) ||
        (invisibleDetection.detectionData.detectionPrescriptionStatus === 'PRESCRIBED' &&
            !currentObjectsFilters.prescripted)
    ) {
        objectFiltersUpdated.prescripted = null;
    }

    // we do not update interfaceDrawn as not visible on the user interface

    if (currentObjectsFilters.interfaceDrawn !== 'ALL') {
        console.error('interfaceDrawn filter is not set to all, update filter function may not work correctly');
    }

    const detectionObjectGeoCustomZoneUuids = invisibleDetectionObject.geoCustomZones.map(({ uuid }) => uuid);

    // A zoneless detection used to be revealed by clearing the zone filter (show all),
    // but an empty zone filter is now forbidden (zones urbaines are blocked). Such a
    // detection stays visible through the open detail panel; we no longer empty the filter.

    if (
        detectionObjectGeoCustomZoneUuids.length &&
        !detectionObjectGeoCustomZoneUuids.some((uuid) => currentObjectsFilters.customZonesUuids.includes(uuid))
    ) {
        objectFiltersUpdated.customZonesUuids.push(...detectionObjectGeoCustomZoneUuids);
    }

    return objectFiltersUpdated;
};

// The filters getFiltersToMakeVisible widened, as 'Type + Zones', or 'Aucun'.
export const getForceVisibleTrackingName = (
    currentObjectsFilters: ObjectsFilter,
    objectFiltersUpdated: ObjectsFilter,
): string => {
    const widenedFilters = [
        objectFiltersUpdated.objectTypesUuids.length !== currentObjectsFilters.objectTypesUuids.length && 'Type',
        objectFiltersUpdated.detectionValidationStatuses.length !==
            currentObjectsFilters.detectionValidationStatuses.length && 'Validation',
        objectFiltersUpdated.detectionControlStatuses.length !==
            currentObjectsFilters.detectionControlStatuses.length && 'Contrôle',
        objectFiltersUpdated.prescripted !== currentObjectsFilters.prescripted && 'Prescription',
        objectFiltersUpdated.customZonesUuids.length !== currentObjectsFilters.customZonesUuids.length && 'Zones',
        !!currentObjectsFilters.controlPlan && !objectFiltersUpdated.controlPlan && 'Plan de contrôle',
        objectFiltersUpdated.evolutions?.length !== currentObjectsFilters.evolutions?.length && 'Évolution',
    ].filter(Boolean);

    return widenedFilters.length ? widenedFilters.join(' + ') : 'Aucun';
};
