import { ControlPlanParcel, ControlPlanParcelObject } from '@/models/control-plan';
import { formatPlanParcel } from '@/routes/ControlPlan/utils';

// the tabs of a draft
export type DraftSection = 'PROPOSED' | 'WAITING' | 'EXCLUDED';
// a card shows a parcel of a draft, or of the validated plan
export type ParcelCardSection = DraftSection | 'PLANNED';

export const isToVerify = ({ validationStatus }: ControlPlanParcelObject) =>
    validationStatus === 'DETECTED_NOT_VERIFIED';

// as the follow-up counts it: an object found legal or a false detection needs no control any more
export const isToControl = ({ controlStatus, validationStatus }: ControlPlanParcelObject) =>
    controlStatus === 'TO_CONTROL' && validationStatus !== 'LEGITIMATE' && validationStatus !== 'INVALIDATED';

// « Vérifier » opens the sheet on them; the card turns orange while one is left (LST-2)
export const getToVerifyCount = (parcel: ControlPlanParcel) => parcel.objects.filter(isToVerify).length;

export const getToControlCount = (parcel: ControlPlanParcel) => parcel.objects.filter(isToControl).length;

export const getParcelName = (parcel: ControlPlanParcel) => formatPlanParcel(parcel);
