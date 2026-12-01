import React from 'react';

import DetectionDetail, { ControlPlanSheetMode } from '@/components/DetectionDetail';
import { ControlPlanParcel, ControlPlanParcelObject } from '@/models/control-plan';
import { getParcelName, isToControl, isToVerify } from '@/routes/ControlPlan/PlanWorkspace/parcels';
import { trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import classes from './index.module.scss';

// What is left to do on the objects: verify them while the wave is prepared, control them once the plan validated.
const MODES: Record<
    ControlPlanSheetMode,
    {
        isPending: (object: ControlPlanParcelObject) => boolean;
        leftOne: string;
        leftMany: string;
        noneLeft: string;
        nextObject: string;
        nextParcel: string;
    }
> = {
    verify: {
        isPending: isToVerify,
        leftOne: '1 reste à vérifier',
        leftMany: 'restent à vérifier',
        noneLeft: 'tous vérifiés',
        nextObject: 'Objet suivant à vérifier',
        nextParcel: 'Parcelle suivante à vérifier',
    },
    'follow-up': {
        isPending: isToControl,
        leftOne: '1 reste à contrôler',
        leftMany: 'restent à contrôler',
        noneLeft: 'tous traités',
        nextObject: 'Objet suivant à contrôler',
        nextParcel: 'Parcelle suivante à contrôler',
    },
};

interface ComponentProps {
    mode: ControlPlanSheetMode;
    // the parcel's objects when the sheet opened on it: one decided since stays reachable until it closes
    objects: ControlPlanParcelObject[];
    // the parcel as it is now: on a draft, an object found legal or invalid has left it
    parcel?: ControlPlanParcel;
    objectUuid: string;
    // the next parcel of the list with an object still to treat
    nextParcel?: ControlPlanParcel;
    onOpenObject: (objectUuid: string) => void;
    onOpenParcel: (parcel: ControlPlanParcel) => void;
    onClose: () => void;
}

/** The AIGLE sheet of an object, the statuses of the mode editable, and the way to the next one to treat. */
const Component: React.FC<ComponentProps> = ({
    mode,
    objects,
    parcel,
    objectUuid,
    nextParcel,
    onOpenObject,
    onOpenParcel,
    onClose,
}: ComponentProps) => {
    const texts = MODES[mode];
    const live = new Map((parcel?.objects ?? []).map((object) => [object.uuid, object]));
    const isPending = (uuid: string) => {
        const object = live.get(uuid);
        return !!object && texts.isPending(object);
    };
    const position = objects.findIndex(({ uuid }) => uuid === objectUuid);
    const left = objects.filter(({ uuid }) => isPending(uuid)).length;
    // the next one after this one, then from the start
    const nextObject = [...objects.slice(position + 1), ...objects.slice(0, Math.max(position, 0))].find(
        ({ uuid }) => uuid !== objectUuid && isPending(uuid),
    );

    // short: it shares its line with the buttons
    let progress = `Objet ${position + 1} sur ${objects.length} · `;
    if (left) {
        progress += left > 1 ? `${left} ${texts.leftMany}` : texts.leftOne;
    } else {
        progress += texts.noneLeft;
    }

    return (
        <section className={classes.container} aria-label="Fiche de l’objet">
            <div className={classes.detail}>
                <DetectionDetail
                    key={objectUuid}
                    detectionObjectUuid={objectUuid}
                    controlPlanMode={mode}
                    onClose={onClose}
                />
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
                                trackControlPlanEvent(texts.nextObject);
                                onOpenObject(nextObject.uuid);
                            }}
                        >
                            {texts.nextObject}
                        </button>
                    ) : null}
                    {!left && nextParcel ? (
                        <button
                            type="button"
                            className="fr-btn fr-btn--sm"
                            onClick={() => {
                                trackControlPlanEvent(texts.nextParcel);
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
