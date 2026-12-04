import React, { useId, useState } from 'react';

import Collapse from '@/components/dsfr/Collapse';
import { CriteriaSummary, PARCEL_CRITERIA, PARCEL_CRITERION_SUMMARIES } from '@/routes/ControlPlan/criteria';
import { formatCount, SORT_LABELS, trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import ZoneSwatch from '@/routes/ControlPlan/ZoneSwatch';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
import clsx from 'clsx';
import classes from './index.module.scss';

// A single pick is named, several are counted.
const formatPicked = (names: string[], singular: string, plural: string) =>
    names.length === 1 ? names[0] : formatCount(names.length, singular, plural);

interface Item {
    key: string;
    name: string;
    swatch: React.ReactNode;
}

const Items: React.FC<{ items: Item[] }> = ({ items }) => (
    <ul className={classes.items}>
        {items.map(({ key, name, swatch }) => (
            <li key={key}>
                <span className={classes.swatch}>{swatch}</span>
                {name}
            </li>
        ))}
    </ul>
);

interface ComponentProps {
    summary: CriteriaSummary;
    // the most asked for, while the plan is built
    parcelsCount?: number;
    className?: string;
}

/**
 * What the plan was built on: where and how much in one line of counts, the order on the next. « Détail » names
 * them, with the swatches the map draws them with.
 */
const Component: React.FC<ComponentProps> = ({ summary, parcelsCount, className }: ComponentProps) => {
    const id = `criteria-summary-${useId()}`;
    const [expanded, setExpanded] = useState(false);

    const parts = [
        summary.collectivity?.name ?? null,
        formatPicked(
            summary.zones.map(({ name }) => name),
            'zone à enjeux',
            'zones à enjeux',
        ),
        summary.objectTypes
            ? formatPicked(
                  summary.objectTypes.map(({ name }) => name),
                  'type d’objets',
                  'types d’objets',
              )
            : 'tous les types d’objets',
    ].filter((part): part is string => !!part);

    return (
        <div className={clsx(classes.container, className)}>
            <p className={classes.line}>
                {parts.map((part, index) => (
                    <React.Fragment key={part}>
                        {/* the dot ends the part before it: a wrapped line never starts with one */}
                        {index ? <span className={classes.separator}>&nbsp;· </span> : null}
                        <span className={classes.part}>{part}</span>
                    </React.Fragment>
                ))}
            </p>
            <p className={classes.line}>
                <span className={classes.label}>Classées par&nbsp;:</span> {SORT_LABELS[summary.sort]}
                {parcelsCount ? (
                    <>
                        <span className={classes.separator}>&nbsp;· </span>
                        <span className={classes.part}>{formatCount(parcelsCount, 'parcelle')} maximum</span>
                    </>
                ) : null}
                <button
                    type="button"
                    className={clsx(
                        'fr-link fr-link--sm fr-link--icon-right',
                        expanded ? 'fr-icon-arrow-up-s-line' : 'fr-icon-arrow-down-s-line',
                        classes.toggle,
                    )}
                    aria-expanded={expanded}
                    aria-controls={id}
                    onClick={() => {
                        if (!expanded) {
                            trackControlPlanEvent('Détail des critères affiché');
                        }
                        setExpanded(!expanded);
                    }}
                >
                    Détail
                    <span className="fr-sr-only"> des critères</span>
                </button>
            </p>

            <Collapse id={id} expanded={expanded}>
                <dl className={classes.list}>
                    <div className={classes.row}>
                        <dt>Zones à enjeux</dt>
                        <dd>
                            <Items
                                items={summary.zones.map(({ key, name, color }) => ({
                                    key,
                                    name,
                                    swatch: <ZoneSwatch color={color} />,
                                }))}
                            />
                        </dd>
                    </div>
                    <div className={classes.row}>
                        <dt>Types d’objets</dt>
                        <dd>
                            {summary.objectTypes ? (
                                <Items
                                    items={summary.objectTypes.map(({ uuid, name, color }) => ({
                                        key: uuid,
                                        name,
                                        swatch: <ObjectTypeSquare color={color} />,
                                    }))}
                                />
                            ) : (
                                'Tous'
                            )}
                        </dd>
                    </div>
                    {(['officialReportParcels', 'authorizedParcels'] as const).map((field) => (
                        <div key={field} className={classes.row}>
                            <dt>{PARCEL_CRITERIA[field].summaryLabel}</dt>
                            <dd>{PARCEL_CRITERION_SUMMARIES[summary[field]]}</dd>
                        </div>
                    ))}
                </dl>
            </Collapse>
        </div>
    );
};

export default Component;
