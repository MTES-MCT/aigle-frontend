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

// The order of the proposal, picked with the criteria: it also decides which parcels make it.
export const controlPlanSorts = ['OBJECTS_COUNT', 'RECENT_DETECTION', 'PRESCRIPTION_SOON'] as const;
export type ControlPlanSort = (typeof controlPlanSorts)[number];
export const DEFAULT_CONTROL_PLAN_SORT: ControlPlanSort = 'OBJECTS_COUNT';

// « Parcelles avec procédure en cours » / « Autorisation d’urbanisme »: those parcels left out, kept alone, or both
export const controlPlanParcelCriteria = ['WITHOUT', 'WITH', 'ANY'] as const;
export type ControlPlanParcelCriterion = (typeof controlPlanParcelCriteria)[number];
export const DEFAULT_CONTROL_PLAN_PARCEL_CRITERION: ControlPlanParcelCriterion = 'WITHOUT';

export type ControlPlanCollectivityType = 'COMMUNE' | 'EPCI';

// a plan runs on one commune or one EPCI of its group's territory
export interface ControlPlanCollectivity {
    uuid: string;
    name: string;
    // INSEE for a commune, SIREN for an EPCI
    code: string;
    geoZoneType: ControlPlanCollectivityType;
}

export interface ControlPlanReference {
    uuid: string;
    name: string;
}

// a collectivity offered to a new plan: one plan at a time on it, per group
export interface ControlPlanCollectivityOption extends ControlPlanCollectivity {
    activeControlPlan: ControlPlanReference | null;
}

export interface ControlPlanSummary extends ControlPlanReference {
    // null on plans older than the collectivities
    collectivity: ControlPlanCollectivity | null;
}

export interface ControlPlanGroup {
    uuid: string;
    name: string;
    userGroupType: UserGroupType;
    canEdit: boolean;
    // one per collectivity, by its name
    activeControlPlans: ControlPlanSummary[];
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

// An object's sheet on the map: where it stands in each plan covering its parcel (by the commune or its EPCI), and
// for a group running none there, an entry without a plan.
export interface ControlPlanObjectStatus {
    userGroup: { uuid: string; name: string; userGroupType: UserGroupType };
    canEdit: boolean;
    controlPlan: ControlPlanSummary | null;
    // the parcel's commune: where a new plan would run
    commune: ControlPlanCollectivity;
    state: ControlPlanObjectState;
    // ADDABLE only: what adding the parcel sets « À contrôler »
    plannableObjectsCount: number | null;
}

export interface ControlPlanPrerequisites {
    unverifiedObjectsCount: number;
    // active zones à enjeux of the group: a wave needs at least one
    customZonesCount: number;
}

// what a wave computed now with these criteria would find, without writing anything
export interface ControlPlanEligibleCount {
    eligibleParcelsCount: number;
    eligibleObjectsCount: number;
}

// The perimeter is the plan's collectivity; the statuses, score and prescription of the objects are fixed by the API.
export interface ControlPlanCriteria {
    objectTypesUuids: string[];
    // the selected zone groups: a filter, not an order
    customZoneGroups: string[][];
    officialReportParcels: ControlPlanParcelCriterion;
    authorizedParcels: ControlPlanParcelCriterion;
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
    // null on plans closed before the collectivities
    collectivity: ControlPlanCollectivity | null;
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

export interface ControlPlanCriteriaOptions {
    objectTypes: ControlPlanCriteriaOptionObjectType[];
    customZoneGroups: ControlPlanCriteriaOptionZoneGroup[];
    // the only commune of the territory, or the only commune or EPCI a collectivity group is attached to
    defaultCollectivity: ControlPlanCollectivityOption | null;
    // the territory holds one commune: nothing to choose
    singleCollectivity: boolean;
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
    // the cadastral outline, on a planned parcel only (null elsewhere, or once the cadastre dropped it)
    geometry: Polygon | MultiPolygon | null;
}

// The answer to an exclusion: the parcel, and the one of the waiting list that took its place.
export interface ControlPlanParcelExclusion extends ControlPlanParcel {
    replacement: ControlPlanParcel | null;
}

export interface ControlPlanWaveInput {
    parcelsCount: number;
    criteria: ControlPlanCriteria;
}

export interface ControlPlanEligibleCountInput {
    userGroupUuid: string;
    collectivityUuid: string;
    // the plan being prepared: its parcels already taken are left out
    controlPlanUuid?: string;
    criteria: ControlPlanCriteria;
}

export interface ControlPlanValidationReport {
    plannedParcelsCount: number;
    switchedObjectsCount: number;
    skippedParcels: { idParcellaire: string; communeName: string | null }[];
}
