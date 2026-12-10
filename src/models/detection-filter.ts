import { DetectionControlStatus, DetectionValidationStatus } from '@/models/detection';

export type InterfaceDrawnFilter = 'ALL' | 'INSIDE_SELECTED_ZONES' | 'NONE';

// Between the last two millésimes analysed in each commune: KNOWN (seen before too), NEW (first
// seen on the latest one), DISAPPEARED (seen on the previous one, no more on the latest one)
export const detectionEvolutions = ['KNOWN', 'NEW', 'DISAPPEARED'] as const;
export type DetectionEvolution = (typeof detectionEvolutions)[number];

export interface ObjectsFilter {
    objectTypesUuids: string[];
    detectionValidationStatuses: DetectionValidationStatus[];
    detectionControlStatuses: DetectionControlStatus[];
    score: number;
    prescripted: boolean | null;
    interfaceDrawn: InterfaceDrawnFilter;
    customZonesUuids: string[];
    // « Mon plan de contrôle »: the parcels of the active plans of the user's groups (one per group) and the
    // objects « À contrôler »
    controlPlan?: boolean;
    // with `controlPlan`, only the parcels of this active plan
    controlPlanUuid?: string | null;
    // the map's only: the table lists the parcels of the latest millésime
    evolutions?: DetectionEvolution[];
}
