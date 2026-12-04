import React from 'react';

import { ControlPlan } from '@/models/control-plan';
import { COLLECTIVITY_TYPE_LABELS } from '@/routes/ControlPlan/criteria';
import { formatTimestampDay, getPlanLink, getPlanStatus } from '@/routes/ControlPlan/utils';
import classes from './index.module.scss';

interface ComponentProps {
    plans: ControlPlan[];
    onOpen: (plan: ControlPlan) => void;
}

// The plans running now, one per commune or EPCI, by name: a card opens its plan.
const Component: React.FC<ComponentProps> = ({ plans, onOpen }: ComponentProps) => (
    <ul className={classes.list}>
        {[...plans]
            .sort((a, b) => (a.collectivity?.name ?? a.name).localeCompare(b.collectivity?.name ?? b.name, 'fr'))
            .map((plan) => (
                <li key={plan.uuid}>
                    <div className="fr-card fr-card--sm fr-enlarge-link">
                        <div className="fr-card__body">
                            <div className="fr-card__content">
                                <h3 className="fr-card__title">
                                    <a
                                        href={getPlanLink(plan.uuid)}
                                        onClick={(event) => {
                                            // a new tab opens it from the url, this one without a reload
                                            if (event.metaKey || event.ctrlKey || event.shiftKey) {
                                                return;
                                            }
                                            event.preventDefault();
                                            onOpen(plan);
                                        }}
                                    >
                                        {plan.collectivity
                                            ? `${plan.collectivity.name} (${plan.collectivity.code})`
                                            : plan.name}
                                    </a>
                                </h3>
                                <p className="fr-card__desc">{getPlanStatus(plan)}</p>
                                <div className="fr-card__start">
                                    <ul className="fr-badges-group">
                                        {plan.collectivity ? (
                                            <li>
                                                <p className="fr-badge fr-badge--sm">
                                                    {COLLECTIVITY_TYPE_LABELS[plan.collectivity.geoZoneType]}
                                                </p>
                                            </li>
                                        ) : null}
                                        {plan.validatedWavesCount ? null : (
                                            <li>
                                                <p className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon">
                                                    En préparation
                                                </p>
                                            </li>
                                        )}
                                    </ul>
                                </div>
                                <div className="fr-card__end">
                                    <p className="fr-card__detail">
                                        {/* « créé le 04/12/2026 » wraps as a whole */}
                                        {`${plan.name} · créé\u00a0le\u00a0${formatTimestampDay(plan.createdAt)}`}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </li>
            ))}
    </ul>
);

export default Component;
