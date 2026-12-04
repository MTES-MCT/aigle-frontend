import React from 'react';

import DetectionDetail, { ControlPlanSheetMode } from '@/components/DetectionDetail';
import Tooltip from '@/components/dsfr/Tooltip';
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
        leftOne: '1 objet reste à vérifier',
        leftMany: 'objets restent à vérifier',
        noneLeft: 'Parcelle vérifiée',
        nextObject: 'Objet suivant à vérifier',
        nextParcel: 'Parcelle suivante à vérifier',
    },
    'follow-up': {
        isPending: isToControl,
        leftOne: '1 objet reste à contrôler',
        leftMany: 'objets restent à contrôler',
        noneLeft: 'Parcelle traitée',
        nextObject: 'Objet suivant à contrôler',
        nextParcel: 'Parcelle suivante à contrôler',
    },
};

const CLOSE_LABEL = 'Retour à la carte';

interface ComponentProps {
    mode: ControlPlanSheetMode;
    // the parcel's objects when the sheet opened on it: one decided since stays reachable until it closes
    objects: ControlPlanParcelObject[];
    // the parcel as it is now, when listed: on a draft, an object found legal or invalid has left it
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
    // a parcel out of the listed ones (another sort, another follow-up filter) is not done: its objects as they were
    const live = new Map((parcel?.objects ?? objects).map((object) => [object.uuid, object]));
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

    let leftText: string = texts.noneLeft;
    if (left) {
        leftText = left > 1 ? `${left} ${texts.leftMany}` : texts.leftOne;
    }
    const nextAction = !!nextObject || (!left && !!nextParcel);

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
            {/* as the bar of the list beside it: where the agent is, then the way on */}
            <div className={classes.footer}>
                <div className={classes.progress} role="status">
                    <p>
                        <b>
                            Objet {position + 1} sur {objects.length}
                        </b>
                    </p>
                    <p className={classes.left}>{leftText}</p>
                </div>
                <div className={classes.actions}>
                    {/* beside the way on, as the bin beside « Valider le plan »; the only way out once nothing is left */}
                    {nextAction ? (
                        <Tooltip label={CLOSE_LABEL}>
                            <button
                                type="button"
                                className="fr-btn fr-btn--tertiary fr-icon-road-map-line"
                                onClick={onClose}
                            >
                                {CLOSE_LABEL}
                            </button>
                        </Tooltip>
                    ) : (
                        <button type="button" className="fr-btn fr-btn--secondary" onClick={onClose}>
                            {CLOSE_LABEL}
                        </button>
                    )}
                    {nextObject ? (
                        <button
                            type="button"
                            className="fr-btn"
                            onClick={() => {
                                trackControlPlanEvent(texts.nextObject);
                                onOpenObject(nextObject.uuid);
                            }}
                        >
                            Objet suivant
                        </button>
                    ) : null}
                    {!left && nextParcel ? (
                        <button
                            type="button"
                            className="fr-btn"
                            onClick={() => {
                                trackControlPlanEvent(texts.nextParcel);
                                onOpenParcel(nextParcel);
                            }}
                        >
                            Parcelle suivante · {getParcelName(nextParcel)}
                        </button>
                    ) : null}
                </div>
            </div>
        </section>
    );
};

export default Component;
