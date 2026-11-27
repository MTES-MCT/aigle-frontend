import { Timestamped, Uuided } from '@/models/data';
import { DetectionControlStatus, DetectionValidationStatus } from '@/models/detection';
import { DetectionObjectDetailTilesetPreview } from '@/models/detection-object';
import { UserGroupType } from '@/models/user-group';
import { MultiPolygon, Point, Polygon } from 'geojson';

export const controlPlanStatuses = ['ACTIVE', 'CLOSED'] as const;
export type ControlPlanStatus = (typeof controlPlanStatuses)[number];

export const controlPlanWaveStatuses = ['DRAFT', 'VALIDATED'] as const;
export type ControlPlanWaveStatus = (typeof controlPlanWaveStatuses)[number];

export const controlPlanParcelStatuses = ['PROPOSED', 'EXCLUDED', 'PLANNED', 'REMOVED'] as const;
export type ControlPlanParcelStatus = (typeof controlPlanParcelStatuses)[number];

// PROPOSED and WAITING split the proposals of the draft wave at its parcels count (plus the agent's additions)
export const controlPlanParcelSections = ['PROPOSED', 'WAITING', 'EXCLUDED', 'PLANNED', 'REMOVED'] as const;
export type ControlPlanParcelSection = (typeof controlPlanParcelSections)[number];

export const controlPlanFollowUpStatuses = ['TO_CONTROL', 'CONTROLLED', 'RELEASED'] as const;
export type ControlPlanFollowUpStatus = (typeof controlPlanFollowUpStatuses)[number];

// The order of the proposal, picked at its second step: it also decides which parcels make it.
export const controlPlanSorts = ['OBJECTS_COUNT', 'RECENT_DETECTION', 'PRESCRIPTION_SOON'] as const;
export type ControlPlanSort = (typeof controlPlanSorts)[number];
export const DEFAULT_CONTROL_PLAN_SORT: ControlPlanSort = 'OBJECTS_COUNT';

export const controlPlanValidationStatuses = [
    'DETECTED_NOT_VERIFIED',
    'SUSPECT',
] as const satisfies readonly DetectionValidationStatus[];
export type ControlPlanValidationStatus = (typeof controlPlanValidationStatuses)[number];

export interface ControlPlanGroup {
    uuid: string;
    name: string;
    userGroupType: UserGroupType;
    canEdit: boolean;
    // a group runs one plan at a time
    activeControlPlanUuid: string | null;
}

export interface ControlPlanPrerequisites {
    unverifiedObjectsCount: number;
    objectsWithoutParcelCount: number;
    // active zones à enjeux of the group: a wave needs at least one
    customZonesCount: number;
}

// what a wave computed now with these criteria would find, without writing anything
export interface ControlPlanEligibleCount {
    eligibleParcelsCount: number;
    eligibleObjectsCount: number;
}

export interface ControlPlanCriteria {
    // perimeter: both empty means the whole territory of the group
    communesUuids: string[];
    epcisUuids: string[];
    objectTypesUuids: string[];
    scoreMin: number;
    validationStatuses: ControlPlanValidationStatus[];
    includePrescribed: boolean;
    // the selected zone groups: a filter, not an order
    customZoneGroups: string[][];
    excludeAuthorizedParcels: boolean;
    excludeOfficialReportParcels: boolean;
    minObjectsCount: number;
    sort: ControlPlanSort;
}

export interface ControlPlanProposal {
    proposedCount: number;
    waitingCount: number;
    // pulled from the waiting list by an agent, counted in proposedCount
    addedCount: number;
    excludedCount: number;
    objectsCount: number;
    unverifiedObjectsCount: number;
}

export interface ControlPlanWave extends Uuided, Timestamped {
    controlPlanUuid: string;
    number: number;
    controlPlanWaveStatus: ControlPlanWaveStatus;
    criteria: ControlPlanCriteria;
    parcelsCount: number;
    eligibleParcelsCount: number;
    computedAt: string | null;
    validatedAt: string | null;
    proposal: ControlPlanProposal;
}

export interface ControlPlanCounters {
    planned: number;
    toControl: number;
    controlled: number;
    released: number;
    removed: number;
    excluded: number;
}

export interface ControlPlan extends Uuided, Timestamped {
    // « Plan de contrôle <year> » unless named otherwise: tells the closed plans apart
    name: string;
    controlPlanStatus: ControlPlanStatus;
    userGroup: { uuid: string; name: string };
    closedAt: string | null;
    canEdit: boolean;
    validatedWavesCount: number;
    draftWave: ControlPlanWave | null;
    // its criteria prefill the next wave
    lastValidatedWave: ControlPlanWave | null;
    counters: ControlPlanCounters;
}

export interface ControlPlanCriteriaOptionObjectType {
    uuid: string;
    name: string;
    color: string;
    status: 'VISIBLE' | 'OTHER_CATEGORY' | 'HIDDEN';
}

export interface ControlPlanCriteriaOptionZoneGroup {
    key: string;
    name: string;
    color: string | null;
    // the category's, or the zone's when alone
    description: string | null;
    customZoneUuids: string[];
}

export interface ControlPlanPerimeterZone {
    uuid: string;
    name: string;
    code: string;
}

export interface ControlPlanCriteriaOptions {
    objectTypes: ControlPlanCriteriaOptionObjectType[];
    customZoneGroups: ControlPlanCriteriaOptionZoneGroup[];
    // the communes or EPCIs of a collectivity group, empty for a DDTM or a department
    defaultPerimeter: { communes: ControlPlanPerimeterZone[]; epcis: ControlPlanPerimeterZone[] };
    // the only commune of the group's territory: no perimeter to choose
    singleCommune: ControlPlanPerimeterZone | null;
}

export interface ControlPlanParcelCommune {
    uuid: string;
    name: string;
    code: string;
}

export interface ControlPlanParcelObjectType {
    uuid: string;
    name: string;
    color: string;
    count: number;
}

// An object of a draft's parcel still to treat, as it is now.
export interface ControlPlanParcelObject {
    uuid: string;
    detectionUuid: string;
    objectType: { uuid: string; name: string; color: string };
    validationStatus: DetectionValidationStatus;
    // first seen on the last millésime
    isNew: boolean;
    geometry: Polygon | MultiPolygon | Point;
}

export interface ControlPlanParcel extends Uuided {
    controlPlanParcelStatus: ControlPlanParcelStatus;
    rank: number;
    waveNumber: number | null;
    // null once a cadastre re-import dropped the parcel
    parcelUuid: string | null;
    idParcellaire: string;
    prefix: string;
    section: string;
    numParcel: number;
    commune: ControlPlanParcelCommune | null;
    // m², null once a cadastre re-import dropped the parcel
    contenance: number | null;
    objectsCount: number;
    newObjectsCount: number;
    unverifiedObjectsCount: number;
    // pulled from the waiting list by an agent, on top of the parcels count
    addedByAgent: boolean;
    zoneNames: string[];
    objectTypes: ControlPlanParcelObjectType[];
    detectionObjectUuids: string[];
    // the nearest estimated prescription (YYYY-MM-DD), set when the wave ranked on « Prescription proche »
    prescriptionDate: string | null;
    followUpStatus: ControlPlanFollowUpStatus | null;
    statusChangedAt: string | null;
    // proposed because a parcel ranked before it was excluded
    fromWaitingList: boolean;
    // live, on the draft's sections only (else empty)
    objects: ControlPlanParcelObject[];
}

// The answer to an exclusion: the parcel, and the one of the waiting list that took its place.
export interface ControlPlanParcelExclusion extends ControlPlanParcel {
    replacement: ControlPlanParcel | null;
}

// Where the objects « À contrôler » of a parcel outside the plan come from.
export type OutOfPlanOrigin =
    | { type: 'CLOSED_PLAN'; uuid: string; name: string }
    | { type: 'OTHER_GROUP_PLAN' }
    | { type: 'NONE' };

export interface OutOfPlanParcel extends Uuided {
    idParcellaire: string;
    prefix: string;
    section: string;
    numParcel: number;
    commune: ControlPlanParcelCommune;
    zoneNames: string[];
    detectionsCount: number;
    detectionsCountByObjectType: {
        objectTypeName: string;
        objectTypeUuid: string;
        objectTypeColor: string;
        count: number;
    }[];
    detectionObjectUuids: string[];
    origins: OutOfPlanOrigin[];
}

export interface ControlPlanParcelPreviewObject {
    uuid: string;
    objectTypeName: string;
    objectTypeColor: string;
    geometry: Polygon | MultiPolygon | Point;
    detectionControlStatus: DetectionControlStatus;
    detectionValidationStatus: DetectionValidationStatus;
}

export interface ControlPlanParcelPreviewYearObject {
    uuid: string;
    objectTypeName: string;
    objectTypeColor: string;
    geometry: Polygon | MultiPolygon | Point;
}

export interface ControlPlanParcelPreview {
    parcelGeometry: Polygon | MultiPolygon | null;
    bounds: [number, number, number, number] | null;
    // the objects as they are now
    detectionObjects: ControlPlanParcelPreviewObject[];
    // each year with the objects as detected on it
    tileSetPreviews: (DetectionObjectDetailTilesetPreview & {
        detectionObjects: ControlPlanParcelPreviewYearObject[];
    })[];
}

export interface ControlPlanWaveInput {
    parcelsCount: number;
    criteria: ControlPlanCriteria;
}

export interface ControlPlanValidationReport {
    plannedParcelsCount: number;
    switchedObjectsCount: number;
    skippedParcels: { idParcellaire: string; communeName: string | null }[];
}
