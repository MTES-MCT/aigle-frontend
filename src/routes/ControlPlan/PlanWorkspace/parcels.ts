import { ControlPlanParcel } from '@/models/control-plan';
import { formatPlanParcel } from '@/routes/ControlPlan/utils';

export type ParcelCardSection = 'PROPOSED' | 'WAITING' | 'EXCLUDED';

// « Vérifier » opens the sheet on them; the card turns orange while one is left (LST-2)
export const getToVerifyCount = (parcel: ControlPlanParcel) =>
    parcel.objects.filter(({ validationStatus }) => validationStatus === 'DETECTED_NOT_VERIFIED').length;

export const getParcelName = (parcel: ControlPlanParcel) => formatPlanParcel(parcel);
