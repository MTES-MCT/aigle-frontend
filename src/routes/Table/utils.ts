import { SortOrder } from '@/components/dsfr/Table';
import { ObjectsFilter } from '@/models/detection-filter';

export interface FormValues {
    communesUuids: string[];
    epcisUuids: string[];
    departmentsUuids: string[];
    regionsUuids: string[];
}

export interface DataTableFilter extends ObjectsFilter, FormValues {}

// The table lists every parcel: the map's « Mon plan de contrôle », in the shared filter, does not narrow it.
export const withoutControlPlan = (objectsFilter: ObjectsFilter): ObjectsFilter => ({
    ...objectsFilter,
    controlPlan: false,
    controlPlanUuid: null,
});

export interface TableOrder<F extends string = string> {
    sortOrder?: SortOrder;
    field: F;
}

// the API `ordering` param: the field, prefixed with `-` when descending
export const getOrdering = ({ sortOrder, field }: TableOrder) => (sortOrder === 'asc' ? field : `-${field}`);
