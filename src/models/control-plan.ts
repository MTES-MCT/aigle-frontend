import { Timestamped, Uuided } from '@/models/data';
import { DetectionControlStatus, DetectionValidationStatus } from '@/models/detection';
import { UserGroupType } from '@/models/user-group';
import { MultiPolygon, Point, Polygon } from 'geojson';

export const controlPlanStatuses = ['ACTIVE', 'CLOSED'] as const;
export type ControlPlanStatus = (typeof controlPlanStatuses)[number];

export const controlPlanWaveStatuses = ['DRAFT', 'VALIDATED'] as const;
export type ControlPlanWaveStatus = (typeof controlPlanWaveStatuses)[number];

export const controlPlanParcelStatuses = ['PROPOSED', 'EXCLUDED', 'PLANNED', 'REMOVED'] as const;
export type ControlPlanParcelStatus = (typeof controlPlanParcelStatuses)[number];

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

export const controlPlanObjectStates = [
    'NO_PLAN',
    'OBJECT_IN_PLAN',
    // its parcel is in the plan, not the object (another type, detected since…)
    'PARCEL_IN_PLAN',
    // no wave validated yet: the plan takes no parcel by hand
    'IN_PREPARATION',
    'NO_PARCEL',
    // none of the parcel's objects can turn « À contrôler »
    'NOTHING_TO_CONTROL',
    'ADDABLE',
] as const;
export type ControlPlanObjectState = (typeof controlPlanObjectStates)[number];

// An object's sheet on the map: where it stands in the plan of each of the agent's groups holding it.
export interface ControlPlanObjectStatus {
    userGroup: { uuid: string; name: string; userGroupType: UserGroupType };
    canEdit: boolean;
    controlPlan: { uuid: string; name: string } | null;
    state: ControlPlanObjectState;
    // ADDABLE only: what adding the parcel sets « À contrôler »
    plannableObjectsCount: number | null;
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

// An object of a parcel as it is now: one still to treat on the draft's, one the plan set « À contrôler » on a
// planned one (treated since or not).
export interface ControlPlanParcelObject {
    uuid: string;
    detectionUuid: string;
    objectType: { uuid: string; name: string; color: string };
    validationStatus: DetectionValidationStatus;
    controlStatus: DetectionControlStatus;
    // first seen on the last millésime
    isNew: boolean;
    geometry: Polygon | MultiPolygon | Point;
}

export interface ControlPlanParcel extends Uuided {
    controlPlanParcelStatus: ControlPlanParcelStatus;
    rank: number;
    // null on a parcel added by hand from an object's sheet (and an exclusion of a dropped draft)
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
    // live: those still to treat on the draft's sections, the plan's own on a planned parcel; else empty
    objects: ControlPlanParcelObject[];
}

// The answer to an exclusion: the parcel, and the one of the waiting list that took its place.
export interface ControlPlanParcelExclusion extends ControlPlanParcel {
    replacement: ControlPlanParcel | null;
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
