import { SortOrder } from '@/components/dsfr/Table';
import { ObjectsFilter } from '@/models/detection-filter';
import { DEFAULT_DETECTION_EVOLUTIONS } from '@/utils/objects-filter';

export interface FormValues {
    communesUuids: string[];
    epcisUuids: string[];
    departmentsUuids: string[];
    regionsUuids: string[];
}

export interface DataTableFilter extends ObjectsFilter, FormValues {}

// The table lists every parcel of the latest millésime: the map's « Mon plan de contrôle » and evolutions
// (new / disappeared objects), in the shared filter, do not narrow it.
export const withoutMapOnlyFilters = (objectsFilter: ObjectsFilter): ObjectsFilter => ({
    ...objectsFilter,
    controlPlan: false,
    controlPlanUuid: null,
    evolutions: DEFAULT_DETECTION_EVOLUTIONS,
});

export interface TableOrder<F extends string = string> {
    sortOrder?: SortOrder;
    field: F;
}

// the API `ordering` param: the field, prefixed with `-` when descending
export const getOrdering = ({ sortOrder, field }: TableOrder) => (sortOrder === 'asc' ? field : `-${field}`);
