import {
    ControlPlanCollectivity,
    ControlPlanCollectivityOption,
    ControlPlanCriteria,
    ControlPlanCriteriaOptions,
    ControlPlanCriteriaOptionZoneGroup,
    ControlPlanParcelCriterion,
    ControlPlanSort,
    ControlPlanWaveInput,
    DEFAULT_CONTROL_PLAN_PARCEL_CRITERION,
    DEFAULT_CONTROL_PLAN_SORT,
} from '@/models/control-plan';
import { OTHER_OBJECT_TYPE } from '@/utils/constants';

export const DEFAULT_PARCELS_COUNT = 50;
export const MAX_PARCELS_COUNT = 5000;

export interface ZoneGroupRow extends ControlPlanCriteriaOptionZoneGroup {
    selected: boolean;
}

// Everything the first step picks: where, which parcels, in which order, how many.
export interface CriteriaFormState {
    // null until picked
    collectivity: ControlPlanCollectivityOption | null;
    // as the filters panel shows them: OTHER_OBJECT_TYPE.uuid stands for the « Autres » types
    objectTypesUuids: string[];
    // every zone group of the plan's group, in the order of the options
    zoneGroups: ZoneGroupRow[];
    officialReportParcels: ControlPlanParcelCriterion;
    authorizedParcels: ControlPlanParcelCriterion;
    sort: ControlPlanSort;
    parcelsCount: number;
}

export type CriteriaFormErrors = Partial<Record<keyof CriteriaFormState, string>>;

const getOtherObjectTypesUuids = (options: ControlPlanCriteriaOptions) =>
    options.objectTypes.filter(({ status }) => status === 'OTHER_CATEGORY').map(({ uuid }) => uuid);

// The types an earlier wave or plan picked that the group no longer has are dropped: the API would refuse them.
const toDisplayedObjectTypesUuids = (options: ControlPlanCriteriaOptions, objectTypesUuids: string[]) => {
    const otherUuids = new Set(getOtherObjectTypesUuids(options));
    const knownUuids = new Set(options.objectTypes.map(({ uuid }) => uuid));

    return Array.from(
        new Set(
            objectTypesUuids
                .filter((uuid) => knownUuids.has(uuid))
                .map((uuid) => (otherUuids.has(uuid) ? OTHER_OBJECT_TYPE.uuid : uuid)),
        ),
    );
};

// Every zone group is ticked by default; a previous wave ticks those it picked (a zone it did not know stays unticked).
const getZoneGroupRows = (options: ControlPlanCriteriaOptions, criteria?: ControlPlanCriteria): ZoneGroupRow[] => {
    const pickedUuids = criteria ? new Set(criteria.customZoneGroups.flat()) : null;

    return options.customZoneGroups.map((group) => ({
        ...group,
        selected: !pickedUuids || group.customZoneUuids.some((uuid) => pickedUuids.has(uuid)),
    }));
};

interface InitialCriteria {
    criteria?: ControlPlanCriteria;
    parcelsCount?: number;
    // the plan's own, once it exists
    collectivity?: ControlPlanCollectivity | null;
    // asked for in the url (an object's sheet on the map)
    requestedCollectivity?: ControlPlanCollectivityOption | null;
}

export const getInitialCriteriaFormState = (
    options: ControlPlanCriteriaOptions,
    { criteria, parcelsCount, collectivity, requestedCollectivity }: InitialCriteria = {},
): CriteriaFormState => ({
    // the plan's own collectivity is not « taken » by it
    collectivity: collectivity
        ? { ...collectivity, activeControlPlan: null }
        : requestedCollectivity ?? options.defaultCollectivity,
    objectTypesUuids: criteria
        ? toDisplayedObjectTypesUuids(options, criteria.objectTypesUuids)
        : options.objectTypes.filter(({ status }) => status === 'VISIBLE').map(({ uuid }) => uuid),
    zoneGroups: getZoneGroupRows(options, criteria),
    officialReportParcels: criteria?.officialReportParcels ?? DEFAULT_CONTROL_PLAN_PARCEL_CRITERION,
    authorizedParcels: criteria?.authorizedParcels ?? DEFAULT_CONTROL_PLAN_PARCEL_CRITERION,
    sort: criteria?.sort ?? DEFAULT_CONTROL_PLAN_SORT,
    parcelsCount: parcelsCount ?? DEFAULT_PARCELS_COUNT,
});

/** The plan already running on the picked collectivity, unless it is the one being prepared. */
export const getTakenBy = (state: CriteriaFormState, planUuid?: string) => {
    const activeControlPlan = state.collectivity?.activeControlPlan;
    return activeControlPlan && activeControlPlan.uuid !== planUuid ? activeControlPlan : null;
};

export const validateCriteriaFormState = (state: CriteriaFormState, planUuid?: string): CriteriaFormErrors => {
    const errors: CriteriaFormErrors = {};

    if (!state.collectivity) {
        errors.collectivity = 'Choisissez une commune ou un EPCI.';
    } else if (getTakenBy(state, planUuid)) {
        errors.collectivity = 'Un plan est déjà en cours sur cette collectivité.';
    }
    if (!state.zoneGroups.some(({ selected }) => selected)) {
        errors.zoneGroups = 'Sélectionnez au moins une zone à enjeux.';
    }
    if (!state.objectTypesUuids.length) {
        errors.objectTypesUuids = 'Sélectionnez au moins un type d’objet.';
    }
    if (!Number.isInteger(state.parcelsCount) || state.parcelsCount < 1 || state.parcelsCount > MAX_PARCELS_COUNT) {
        errors.parcelsCount = `Indiquez un nombre entier entre 1 et ${MAX_PARCELS_COUNT}.`;
    }

    return errors;
};

export const criteriaFormStateToInput = (
    state: CriteriaFormState,
    options: ControlPlanCriteriaOptions,
): ControlPlanWaveInput => {
    const otherUuids = getOtherObjectTypesUuids(options);
    const objectTypesUuids = state.objectTypesUuids.flatMap((uuid) =>
        uuid === OTHER_OBJECT_TYPE.uuid ? otherUuids : [uuid],
    );

    return {
        parcelsCount: state.parcelsCount,
        criteria: {
            objectTypesUuids: Array.from(new Set(objectTypesUuids)),
            customZoneGroups: state.zoneGroups
                .filter(({ selected }) => selected)
                .map(({ customZoneUuids }) => customZoneUuids),
            officialReportParcels: state.officialReportParcels,
            authorizedParcels: state.authorizedParcels,
            sort: state.sort,
        },
    };
};

export const toggleZoneGroup = (zoneGroups: ZoneGroupRow[], key: string, selected: boolean): ZoneGroupRow[] =>
    zoneGroups.map((group) => (group.key === key ? { ...group, selected } : group));

// on the container of a field: the focus goes to its first control when it holds an error
export const CRITERIA_FIELD_ATTRIBUTE = 'data-criteria-field';

export const CRITERIA_FIELD_LABELS: Partial<Record<keyof CriteriaFormState, string>> = {
    collectivity: 'Collectivité',
    zoneGroups: 'Zones à enjeux',
    objectTypesUuids: 'Types d’objets',
    parcelsCount: 'Nombre maximum de parcelles',
};

// In the order of the form: the first one gets the focus when the criteria are invalid.
export const CRITERIA_FIELDS_ORDER: (keyof CriteriaFormState)[] = [
    'collectivity',
    'zoneGroups',
    'objectTypesUuids',
    'parcelsCount',
];

/** « Bédarieux (34028) », « CC Grand Orb (200017341) »: the code tells two namesakes apart. */
export const formatCollectivity = ({ name, code }: ControlPlanCollectivity) => `${name} (${code})`;

export const COLLECTIVITY_TYPE_LABELS: Record<ControlPlanCollectivity['geoZoneType'], string> = {
    COMMUNE: 'Commune',
    EPCI: 'EPCI',
};

// « Autres critères »: those parcels are left out of the plan unless the agent includes them.
export const PARCEL_CRITERIA = {
    officialReportParcels: {
        label: 'Inclure les parcelles avec une procédure en cours',
        summaryLabel: 'Procédure en cours',
        definition:
            'Un objet de la parcelle est ou a été «\u00a0PV dressé\u00a0», «\u00a0Astreinte administrative\u00a0» ou «\u00a0En jugement\u00a0».',
    },
    authorizedParcels: {
        label: 'Inclure les parcelles avec une autorisation d’urbanisme',
        summaryLabel: 'Autorisation d’urbanisme',
        definition: 'Une autorisation d’urbanisme est enregistrée sur un objet de la parcelle.',
    },
} satisfies Record<
    'officialReportParcels' | 'authorizedParcels',
    { label: string; summaryLabel: string; definition: string }
>;

// WITH (those parcels only) is no longer offered, but waves computed with it still show it
export const PARCEL_CRITERION_SUMMARIES: Record<ControlPlanParcelCriterion, string> = {
    WITHOUT: 'Parcelles écartées',
    ANY: 'Parcelles incluses',
    WITH: 'Seules ces parcelles',
};

/** The form includes or leaves out those parcels: a draft computed with WITH reopens with them included. */
export const toEditableCriteriaFormState = (state: CriteriaFormState): CriteriaFormState => ({
    ...state,
    officialReportParcels: state.officialReportParcels === 'WITHOUT' ? 'WITHOUT' : 'ANY',
    authorizedParcels: state.authorizedParcels === 'WITHOUT' ? 'WITHOUT' : 'ANY',
});

export interface CriteriaSummary {
    collectivity: ControlPlanCollectivity | null;
    zones: Pick<ZoneGroupRow, 'key' | 'name' | 'color'>[];
    // null when every type is picked
    objectTypes: { uuid: string; name: string; color: string }[] | null;
    officialReportParcels: ControlPlanParcelCriterion;
    authorizedParcels: ControlPlanParcelCriterion;
    sort: ControlPlanSort;
}

/** What a plan was built on, for the head of its second step and its follow-up. */
export const getCriteriaSummary = (
    state: CriteriaFormState,
    options: ControlPlanCriteriaOptions,
    collectivity: ControlPlanCollectivity | null,
): CriteriaSummary => {
    const displayedTypes = [
        ...options.objectTypes.filter(({ status }) => status !== 'OTHER_CATEGORY'),
        ...(options.objectTypes.some(({ status }) => status === 'OTHER_CATEGORY') ? [OTHER_OBJECT_TYPE] : []),
    ];
    const selectedTypes = displayedTypes.filter(({ uuid }) => state.objectTypesUuids.includes(uuid));

    return {
        collectivity,
        zones: state.zoneGroups.filter(({ selected }) => selected),
        objectTypes:
            selectedTypes.length < displayedTypes.length
                ? selectedTypes.map(({ uuid, name, color }) => ({ uuid, name, color }))
                : null,
        officialReportParcels: state.officialReportParcels,
        authorizedParcels: state.authorizedParcels,
        sort: state.sort,
    };
};
