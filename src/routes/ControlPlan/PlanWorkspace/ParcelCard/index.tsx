import React from 'react';

import { ControlPlanParcel } from '@/models/control-plan';
import { getParcelName, getToVerifyCount, ParcelCardSection } from '@/routes/ControlPlan/PlanWorkspace/parcels';
import { formatCount, formatPrescriptionDate } from '@/routes/ControlPlan/utils';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
import clsx from 'clsx';
import classes from './index.module.scss';

interface TypeCount {
    name: string;
    color: string;
    count: number;
}

// The live objects by type (the draft's sections), else what the proposal saw (an excluded parcel).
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
    // its place in the ranking as ordered now, from 1; none for an excluded parcel
    position?: number;
    section: ParcelCardSection;
    // located on the map, or its object open in the sheet
    highlighted: boolean;
    pending: boolean;
    canEdit: boolean;
    onLocate: () => void;
    onVerify: () => void;
    onExclude: () => void;
    onInclude: () => void;
    onRestore: () => void;
}

/** A parcel of the plan as a DSFR card: what to find there, and what to do with it. */
const Component: React.FC<ComponentProps> = ({
    parcel,
    position,
    section,
    highlighted,
    pending,
    canEdit,
    onLocate,
    onVerify,
    onExclude,
    onInclude,
    onRestore,
}: ComponentProps) => {
    const name = getParcelName(parcel);
    const typeCounts = getTypeCounts(parcel);
    const objectsCount = parcel.objects.length || parcel.objectsCount;
    const newCount = parcel.objects.length
        ? parcel.objects.filter(({ isNew }) => isNew).length
        : parcel.newObjectsCount;
    const toVerify = section === 'PROPOSED' ? getToVerifyCount(parcel) : 0;
    // the proposed parcels are on the map: their title locates them
    const locatable = section === 'PROPOSED';
    const fromWaitingList = section === 'PROPOSED' && (parcel.fromWaitingList || parcel.addedByAgent);

    let action: React.ReactNode = null;
    if (canEdit && section === 'PROPOSED') {
        action = (
            <>
                {toVerify ? (
                    <li>
                        <button
                            type="button"
                            className="fr-btn"
                            aria-label={`Vérifier les objets de la parcelle ${name}`}
                            onClick={onVerify}
                        >
                            Vérifier
                        </button>
                    </li>
                ) : null}
                <li>
                    <button
                        type="button"
                        className="fr-btn fr-btn--secondary"
                        aria-label={`Écarter la parcelle ${name} de la sélection`}
                        disabled={pending}
                        onClick={onExclude}
                    >
                        Écarter
                    </button>
                </li>
            </>
        );
    } else if (canEdit && section !== 'PROPOSED') {
        const include = section === 'WAITING';
        action = (
            <li>
                <button
                    type="button"
                    className="fr-btn fr-btn--secondary"
                    aria-label={`${include ? 'Ajouter au plan' : 'Réintégrer'} la parcelle ${name}`}
                    disabled={pending}
                    onClick={include ? onInclude : onRestore}
                >
                    {include ? 'Ajouter au plan' : 'Réintégrer'}
                </button>
            </li>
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
                            {toVerify || fromWaitingList || parcel.prescriptionDate ? (
                                <ul className="fr-badges-group">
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
                                {[position ? `Rang ${position}` : null, parcel.commune?.name]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                        </div>
                        {parcel.zoneNames.length || action ? (
                            <div className={clsx('fr-card__end', classes.end)}>
                                {parcel.zoneNames.length ? (
                                    <p className="fr-card__detail fr-icon-map-pin-2-line">
                                        <span className="fr-sr-only">Zones à enjeux : </span>
                                        {parcel.zoneNames.join(', ')}
                                    </p>
                                ) : null}
                                {action ? (
                                    <ul className="fr-btns-group fr-btns-group--inline-reverse fr-btns-group--inline fr-btns-group--sm fr-btns-group--right">
                                        {action}
                                    </ul>
                                ) : null}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </li>
    );
};

export default Component;
