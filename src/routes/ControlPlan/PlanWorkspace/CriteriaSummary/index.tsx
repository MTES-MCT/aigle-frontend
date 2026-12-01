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
// past this many squares the count says the rest
const SWATCHES_SHOWN = 6;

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

interface ComponentProps {
    summary: CriteriaSummary;
    // the most asked for, while the plan is built
    parcelsCount?: number;
    className?: string;
}

/**
 * What the plan was built on, in one line: the zones and the object types counted beside the swatches the map
 * draws them with. « Détail » unfolds them named, in the words of the criteria step.
 */
const Component: React.FC<ComponentProps> = ({ summary, parcelsCount, className }: ComponentProps) => {
    const id = `criteria-summary-${useId()}`;
    const [expanded, setExpanded] = useState(false);

    return (
        <div className={clsx(classes.container, className)}>
            <p className={classes.line}>
                <span className={classes.part}>
                    <span className={classes.swatches}>
                        {summary.zones.slice(0, SWATCHES_SHOWN).map(({ key, color }) => (
                            <ZoneSwatch key={key} color={color} />
                        ))}
                    </span>
                    {formatPicked(
                        summary.zones.map(({ name }) => name),
                        'zone à enjeux',
                        'zones à enjeux',
                    )}
                </span>
                <span className={classes.part}>
                    {summary.objectTypes ? (
                        <span className={classes.swatches}>
                            {summary.objectTypes.slice(0, SWATCHES_SHOWN).map(({ uuid, color }) => (
                                <ObjectTypeSquare key={uuid} color={color} />
                            ))}
                        </span>
                    ) : null}
                    {summary.objectTypes
                        ? formatPicked(
                              summary.objectTypes.map(({ name }) => name),
                              'type d’objets',
                              'types d’objets',
                          )
                        : 'Tous les types d’objets'}
                </span>
                {summary.perimeter.length ? (
                    <span className={classes.part}>
                        {formatPicked(summary.perimeter, 'commune ou EPCI', 'communes ou EPCI')}
                    </span>
                ) : null}
                {parcelsCount ? (
                    <span className={classes.part}>{formatCount(parcelsCount, 'parcelle')} max.</span>
                ) : null}
                <button
                    type="button"
                    className={clsx(
                        'fr-link fr-link--sm fr-link--icon-right',
                        expanded ? 'fr-icon-arrow-up-s-line' : 'fr-icon-arrow-down-s-line',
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
                            <ul className={classes.items}>
                                {summary.zones.map(({ key, name, color }) => (
                                    <li key={key}>
                                        <ZoneSwatch color={color} />
                                        {name}
                                    </li>
                                ))}
                            </ul>
                        </dd>
                    </div>
                    {summary.perimeter.length ? (
                        <div className={classes.row}>
                            <dt>Périmètre</dt>
                            <dd>{formatPerimeter(summary.perimeter)}</dd>
                        </div>
                    ) : null}
                    <div className={classes.row}>
                        <dt>Types d’objets</dt>
                        <dd>
                            {summary.objectTypes ? (
                                <ul className={classes.items}>
                                    {summary.objectTypes.map(({ uuid, name, color }) => (
                                        <li key={uuid}>
                                            <ObjectTypeSquare color={color} />
                                            {name}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                'Tous'
                            )}
                        </dd>
                    </div>
                    {parcelsCount ? (
                        <div className={classes.row}>
                            <dt>Nombre</dt>
                            <dd>{formatCount(parcelsCount, 'parcelle')} au maximum</dd>
                        </div>
                    ) : null}
                </dl>
            </Collapse>
        </div>
    );
};

export default Component;
