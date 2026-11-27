import React from 'react';

import { CriteriaSummary } from '@/routes/ControlPlan/criteria';
import { formatCount } from '@/routes/ControlPlan/utils';
import ZoneSwatch from '@/routes/ControlPlan/ZoneSwatch';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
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

interface ComponentProps {
    summary: CriteriaSummary;
    parcelsCount: number;
    className?: string;
}

/**
 * What the plan was built on, read in the words and with the swatches of the criteria step: a zone as the map
 * tints it, an object type as the map outlines it.
 */
const Component: React.FC<ComponentProps> = ({ summary, parcelsCount, className }: ComponentProps) => (
    <dl className={className ? `${classes.list} ${className}` : classes.list}>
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
        <div className={classes.row}>
            <dt>Nombre</dt>
            <dd>{formatCount(parcelsCount, 'parcelle')} au maximum</dd>
        </div>
    </dl>
);

export default Component;
