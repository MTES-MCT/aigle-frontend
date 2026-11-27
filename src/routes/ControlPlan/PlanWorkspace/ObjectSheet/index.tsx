import React from 'react';

import DetectionDetail from '@/components/DetectionDetail';
import { ControlPlanParcel, ControlPlanParcelObject } from '@/models/control-plan';
import { getParcelName } from '@/routes/ControlPlan/PlanWorkspace/parcels';
import { trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import classes from './index.module.scss';

const isToVerify = (object?: ControlPlanParcelObject) => object?.validationStatus === 'DETECTED_NOT_VERIFIED';

interface ComponentProps {
    // the parcel's objects when the sheet opened on it: one decided since stays reachable until it closes
    objects: ControlPlanParcelObject[];
    // the parcel as it is now: an object found legal or invalid has left it
    parcel?: ControlPlanParcel;
    objectUuid: string;
    // the next parcel of the list with an object still to verify
    nextParcel?: ControlPlanParcel;
    onOpenObject: (objectUuid: string) => void;
    onOpenParcel: (parcel: ControlPlanParcel) => void;
    onClose: () => void;
}

/** The AIGLE sheet of an object, its validation status alone editable, and the way to the next one to verify. */
const Component: React.FC<ComponentProps> = ({
    objects,
    parcel,
    objectUuid,
    nextParcel,
    onOpenObject,
    onOpenParcel,
    onClose,
}: ComponentProps) => {
    const live = new Map((parcel?.objects ?? []).map((object) => [object.uuid, object]));
    const position = objects.findIndex(({ uuid }) => uuid === objectUuid);
    const left = objects.filter(({ uuid }) => isToVerify(live.get(uuid))).length;
    // the next one after this one, then from the start
    const nextObject = [...objects.slice(position + 1), ...objects.slice(0, Math.max(position, 0))].find(
        ({ uuid }) => uuid !== objectUuid && isToVerify(live.get(uuid)),
    );

    let progress = `Objet ${position + 1} sur ${objects.length} de la parcelle · `;
    if (left) {
        progress += left > 1 ? `${left} restent à vérifier` : '1 reste à vérifier';
    } else {
        progress += 'tous vérifiés';
    }

    return (
        <section className={classes.container} aria-label="Fiche de l’objet">
            <div className={classes.detail}>
                <DetectionDetail key={objectUuid} detectionObjectUuid={objectUuid} controlPlanMode onClose={onClose} />
            </div>
            <div className={classes.footer}>
                <p className={classes.progress} role="status">
                    {progress}
                </p>
                <div className={classes.actions}>
                    {nextObject ? (
                        <button
                            type="button"
                            className="fr-btn fr-btn--sm"
                            onClick={() => {
                                trackControlPlanEvent('Objet suivant à vérifier');
                                onOpenObject(nextObject.uuid);
                            }}
                        >
                            Objet suivant à vérifier
                        </button>
                    ) : null}
                    {!left && nextParcel ? (
                        <button
                            type="button"
                            className="fr-btn fr-btn--sm"
                            onClick={() => {
                                trackControlPlanEvent('Parcelle suivante à vérifier');
                                onOpenParcel(nextParcel);
                            }}
                        >
                            Parcelle suivante · {getParcelName(nextParcel)}
                        </button>
                    ) : null}
                    <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={onClose}>
                        Retour à la carte
                    </button>
                </div>
            </div>
        </section>
    );
};

export default Component;
