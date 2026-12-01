import React, { useId, useState } from 'react';

import Collapse from '@/components/dsfr/Collapse';
import { CriteriaSummary } from '@/routes/ControlPlan/criteria';
import { formatCount, trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import ZoneSwatch from '@/routes/ControlPlan/ZoneSwatch';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
import clsx from 'clsx';
import classes from './index.module.scss';

// past this many names the perimeter is a count: thirty communes would bury the rest
const PERIMETER_NAMES_SHOWN = 4;

const formatPerimeter = (names: string[]) => {
    if (names.length <= PERIMETER_NAMES_SHOWN) {
        return names.join(', ');
    }

    const hiddenCount = names.length - PERIMETER_NAMES_SHOWN + 1;
    return `${names.slice(0, PERIMETER_NAMES_SHOWN - 1).join(', ')} et ${hiddenCount} autres`;
};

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
 * What the plan was built on, in one line of counts. « Détail » names them, with the swatches the map draws them
 * with.
 */
const Component: React.FC<ComponentProps> = ({ summary, parcelsCount, className }: ComponentProps) => {
    const id = `criteria-summary-${useId()}`;
    const [expanded, setExpanded] = useState(false);

    const parts = [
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
            : 'Tous les types d’objets',
        summary.perimeter.length ? formatPicked(summary.perimeter, 'commune ou EPCI', 'communes ou EPCI') : null,
        parcelsCount ? `${formatCount(parcelsCount, 'parcelle')} max.` : null,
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
                    {summary.perimeter.length ? (
                        <div className={classes.row}>
                            <dt>Périmètre</dt>
                            <dd>{formatPerimeter(summary.perimeter)}</dd>
                        </div>
                    ) : null}
                </dl>
            </Collapse>
        </div>
    );
};

export default Component;
