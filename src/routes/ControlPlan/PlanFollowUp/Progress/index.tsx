import React from 'react';

import { ControlPlanCounters } from '@/models/control-plan';
import { formatBigInt } from '@/utils/format';
import clsx from 'clsx';
import classes from './index.module.scss';

interface Part {
    key: 'controlled' | 'released' | 'to-control';
    count: number;
    // singular and plural, as the follow-up badges say them
    label: [string, string];
}

interface ComponentProps {
    counters: ControlPlanCounters;
    className?: string;
}

/**
 * Where the plan stands, as a picture of the figures said beside it: its parcels split by follow-up state. What
 * is done fills the bar from the left, what is left to control is its track.
 */
const Component: React.FC<ComponentProps> = ({ counters, className }: ComponentProps) => {
    const parts: Part[] = [
        { key: 'controlled', count: counters.controlled, label: ['Contrôlée', 'Contrôlées'] },
        { key: 'released', count: counters.released, label: ['Sortie du plan', 'Sorties du plan'] },
        { key: 'to-control', count: counters.toControl, label: ['À contrôler', 'À contrôler'] },
    ];

    return (
        <div className={clsx(classes.bar, className)} aria-hidden="true">
            {parts
                .filter(({ count }) => count > 0)
                .map(({ key, count, label }) => (
                    <span
                        key={key}
                        className={clsx(classes.segment, classes[key])}
                        style={{ flexGrow: count }}
                        title={`${count > 1 ? label[1] : label[0]} : ${formatBigInt(count)} (${Math.round((count / counters.planned) * 100)} %)`}
                    />
                ))}
        </div>
    );
};

export default Component;
