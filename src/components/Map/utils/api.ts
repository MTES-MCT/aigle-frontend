import { ObjectsFilter } from '@/models/detection-filter';
import { OTHER_OBJECT_TYPE } from '@/utils/constants';
import { isEvolutionsDefault } from '@/utils/objects-filter';

// The detections of the map only: the other endpoints compare no millésimes.
export const evolutionsToApiParams = ({ evolutions }: ObjectsFilter): { evolutions?: string } =>
    isEvolutionsDefault(evolutions) ? {} : { evolutions: (evolutions ?? []).join(',') };

export const objectsFilterToApiParams = (
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    { controlPlan, controlPlanUuid, evolutions, ...objectsFilter }: ObjectsFilter,
    otherObjectTypesUuids: Set<string>,
): ObjectsFilter => {
    const objectTypesUuids = [...objectsFilter.objectTypesUuids];
    const otherTypeIndex = objectTypesUuids.indexOf(OTHER_OBJECT_TYPE.uuid);

    // we replace with other object types if "other" is in filters
    if (otherTypeIndex > -1) {
        objectTypesUuids.splice(otherTypeIndex, 1);
        objectTypesUuids.push(...otherObjectTypesUuids);
    }

    return {
        ...objectsFilter,
        objectTypesUuids,
        // sent only when on, as the other pages do not know the param
        ...(controlPlan ? { controlPlan } : {}),
        ...(controlPlan && controlPlanUuid ? { controlPlanUuid } : {}),
    };
};
