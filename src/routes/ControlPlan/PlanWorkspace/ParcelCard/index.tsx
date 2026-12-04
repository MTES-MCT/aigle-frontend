import React from 'react';

import { ControlPlanParcel } from '@/models/control-plan';
import BinButton from '@/routes/ControlPlan/BinButton';
import {
    getParcelName,
    getToControlCount,
    getToVerifyCount,
    ParcelCardSection,
} from '@/routes/ControlPlan/PlanWorkspace/parcels';
import {
    FOLLOW_UP_BADGE_CLASSES,
    FOLLOW_UP_LABELS,
    formatCount,
    formatPrescriptionDate,
} from '@/routes/ControlPlan/utils';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
import clsx from 'clsx';
import classes from './index.module.scss';

interface TypeCount {
    name: string;
    color: string;
    count: number;
}

// The live objects by type (the draft's sections, the planned parcels), else what the proposal saw (an excluded
// parcel).
const getTypeCounts = (parcel: ControlPlanParcel): TypeCount[] => {
    if (!parcel.objects.length) {
        return parcel.objectTypes.map(({ name, color, count }) => ({ name, color, count }));
    }

    const counts = new Map<string, TypeCount>();
    parcel.objects.forEach(({ objectType }) => {
        const typeCount = counts.get(objectType.uuid) ?? { name: objectType.name, color: objectType.color, count: 0 };
        counts.set(objectType.uuid, { ...typeCount, count: typeCount.count + 1 });
    });

    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'));
};

interface ComponentProps {
    parcel: ControlPlanParcel;
    // its place in the ranking as ordered now, from 1; none for an excluded parcel; a planned one says its own
    position?: number;
    section: ParcelCardSection;
    // located on the map, or its object open in the sheet
    highlighted: boolean;
    pending: boolean;
    canEdit: boolean;
    // a planned parcel: the wave it came with, noise while the plan has a single one
    waveShown?: boolean;
    onLocate: () => void;
    // opens the sheet on its objects: to verify on a draft, to follow up on the plan
    onVerify: () => void;
    onExclude?: () => void;
    onInclude?: () => void;
    onRestore?: () => void;
    // a planned parcel
    onRemove?: () => void;
}

/** A parcel of the plan as a DSFR card: what to find there, and what to do with it. */
const Component: React.FC<ComponentProps> = ({
    parcel,
    position,
    section,
    highlighted,
    pending,
    canEdit,
    waveShown = false,
    onLocate,
    onVerify,
    onExclude,
    onInclude,
    onRestore,
    onRemove,
}: ComponentProps) => {
    const name = getParcelName(parcel);
    const typeCounts = getTypeCounts(parcel);
    const objectsCount = parcel.objects.length || parcel.objectsCount;
    const newCount = parcel.objects.length
        ? parcel.objects.filter(({ isNew }) => isNew).length
        : parcel.newObjectsCount;
    const planned = section === 'PLANNED';
    const toVerify = section === 'PROPOSED' || planned ? getToVerifyCount(parcel) : 0;
    // the proposed and the planned parcels are on the map: their title locates them
    const locatable = section === 'PROPOSED' || planned;
    const fromWaitingList = section === 'PROPOSED' && (parcel.fromWaitingList || parcel.addedByAgent);

    let rank = position ? `Rang ${position}` : null;
    if (planned) {
        // added from an object's sheet: ranked by no wave
        rank = parcel.waveNumber
            ? `Rang ${parcel.rank}${waveShown ? ` · vague ${parcel.waveNumber}` : ''}`
            : 'Ajout manuel';
    }

    // the buttons of the card, top right: the one taking the parcel out last, on the edge
    let action: React.ReactNode = null;
    if (planned) {
        action = (
            <>
                {parcel.objects.length ? (
                    <button
                        type="button"
                        // what is left to control leads; a treated parcel is only looked at
                        className={clsx('fr-btn fr-btn--sm', !getToControlCount(parcel) && 'fr-btn--secondary')}
                        aria-label={`Voir les objets de la parcelle ${name}`}
                        onClick={onVerify}
                    >
                        Voir les objets
                    </button>
                ) : null}
                {/* a controlled parcel stays: removing it would undo a control */}
                {canEdit && onRemove && parcel.followUpStatus !== 'CONTROLLED' ? (
                    <BinButton
                        small
                        label="Retirer du plan"
                        name={`Retirer du plan la parcelle ${name}`}
                        disabled={pending}
                        onClick={onRemove}
                    />
                ) : null}
            </>
        );
    } else if (canEdit && section === 'PROPOSED') {
        action = (
            <>
                {toVerify ? (
                    <button
                        type="button"
                        className="fr-btn fr-btn--sm"
                        aria-label={`Vérifier les objets de la parcelle ${name}`}
                        onClick={onVerify}
                    >
                        Vérifier
                    </button>
                ) : null}
                <button
                    type="button"
                    className="fr-btn fr-btn--sm fr-btn--secondary"
                    aria-label={`Écarter la parcelle ${name} de la sélection`}
                    disabled={pending}
                    onClick={onExclude}
                >
                    Écarter
                </button>
            </>
        );
    } else if (canEdit) {
        const include = section === 'WAITING';
        action = (
            <button
                type="button"
                className="fr-btn fr-btn--sm fr-btn--secondary"
                aria-label={`${include ? 'Ajouter au plan' : 'Réintégrer'} la parcelle ${name}`}
                disabled={pending}
                onClick={include ? onInclude : onRestore}
            >
                {include ? 'Ajouter au plan' : 'Réintégrer'}
            </button>
        );
    }

    return (
        <li id={`plan-parcel-${parcel.uuid}`} className={clsx(classes.item, highlighted && classes.highlighted)}>
            <div className="fr-card fr-card--sm fr-card--no-arrow">
                <div className="fr-card__body">
                    <div className="fr-card__content">
                        <h3 className="fr-card__title">
                            {locatable ? (
                                <button
                                    type="button"
                                    className={classes.locate}
                                    title={`Localiser la parcelle ${name} sur la carte`}
                                    onClick={onLocate}
                                >
                                    {name}
                                </button>
                            ) : (
                                name
                            )}
                        </h3>
                        <p className={clsx('fr-card__desc', classes.objects)}>
                            <b>{formatCount(objectsCount, 'objet')}</b>
                            {typeCounts.map(({ name: typeName, color, count }) => (
                                <span key={typeName} className={classes.type}>
                                    <ObjectTypeSquare color={color} />
                                    {typeName}&nbsp;: {count}
                                </span>
                            ))}
                            {newCount ? (
                                <span className={classes.new}>dont {formatCount(newCount, 'nouveau', 'nouveaux')}</span>
                            ) : null}
                        </p>
                        <div className="fr-card__start">
                            <div className={classes.meta}>
                                {toVerify || fromWaitingList || parcel.prescriptionDate || parcel.followUpStatus ? (
                                    <ul className="fr-badges-group">
                                        {planned && parcel.followUpStatus ? (
                                            <li>
                                                <p
                                                    className={clsx(
                                                        'fr-badge fr-badge--sm fr-badge--no-icon',
                                                        FOLLOW_UP_BADGE_CLASSES[parcel.followUpStatus],
                                                    )}
                                                >
                                                    {FOLLOW_UP_LABELS[parcel.followUpStatus]}
                                                </p>
                                            </li>
                                        ) : null}
                                        {toVerify ? (
                                            <li>
                                                <p className="fr-badge fr-badge--sm fr-badge--warning">
                                                    {formatCount(toVerify, 'objet à vérifier', 'objets à vérifier')}
                                                </p>
                                            </li>
                                        ) : null}
                                        {parcel.prescriptionDate ? (
                                            <li>
                                                <p className="fr-badge fr-badge--sm fr-badge--no-icon fr-badge--orange-terre-battue">
                                                    {formatPrescriptionDate(parcel.prescriptionDate)}
                                                </p>
                                            </li>
                                        ) : null}
                                        {fromWaitingList ? (
                                            <li>
                                                <p className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon">
                                                    {parcel.addedByAgent ? 'Ajoutée' : 'Liste d’attente'}
                                                </p>
                                            </li>
                                        ) : null}
                                    </ul>
                                ) : null}
                                <p className="fr-card__detail">
                                    {[rank, parcel.commune?.name].filter(Boolean).join(' · ')}
                                </p>
                            </div>
                            {action ? <div className={classes.actions}>{action}</div> : null}
                        </div>
                        {parcel.zoneNames.length ? (
                            <div className={clsx('fr-card__end', classes.end)}>
                                <p className="fr-card__detail fr-icon-map-pin-2-line">
                                    <span className="fr-sr-only">Zones à enjeux&nbsp;: </span>
                                    {parcel.zoneNames.join(', ')}
                                </p>
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </li>
    );
};

export default Component;
