import React from 'react';

import { ControlPlanCounters } from '@/models/control-plan';
import { formatBigInt } from '@/utils/format';
import clsx from 'clsx';
import classes from './index.module.scss';

interface Part {
    key: 'controlled' | 'released' | 'to-control';
    count: number;
    // singular and plural, as the follow-up badges of the table say them
    label: [string, string];
}

const getLabel = ({ count, label }: Part) => (count > 1 ? label[1] : label[0]);

const getShare = (count: number, total: number) => `${Math.round((count / total) * 100)} %`;

interface ComponentProps {
    counters: ControlPlanCounters;
    className?: string;
}

/**
 * Where the plan stands: its parcels split by follow-up state, each figure beside the swatch of its share of
 * the bar. What is done fills the bar from the left, what is left to control is its track.
 */
const Component: React.FC<ComponentProps> = ({ counters, className }: ComponentProps) => {
    const parts: Part[] = [
        { key: 'controlled', count: counters.controlled, label: ['Contrôlée', 'Contrôlées'] },
        { key: 'released', count: counters.released, label: ['Sortie du plan', 'Sorties du plan'] },
        { key: 'to-control', count: counters.toControl, label: ['À contrôler', 'À contrôler'] },
    ];
    // a state nobody is in yet is not a figure, except the two the plan is read by
    const shownParts = parts.filter(({ key, count }) => count > 0 || key !== 'released');

    return (
        <div className={clsx(classes.container, className)}>
            <dl className={classes.figures}>
                {shownParts.map((part) => (
                    <div key={part.key} className={classes.figure}>
                        <dt>
                            <span className={clsx(classes.swatch, classes[part.key])} aria-hidden="true" />
                            {getLabel(part)}
                            <span className={classes.share}>{getShare(part.count, counters.planned)}</span>
                        </dt>
                        <dd>{formatBigInt(part.count)}</dd>
                    </div>
                ))}
            </dl>
            {/* the figures above say it all: the bar is their picture */}
            <div className={classes.bar} aria-hidden="true">
                {parts
                    .filter(({ count }) => count > 0)
                    .map((part) => (
                        <span
                            key={part.key}
                            className={clsx(classes.segment, classes[part.key])}
                            style={{ flexGrow: part.count }}
                            title={`${getLabel(part)} : ${formatBigInt(part.count)} (${getShare(part.count, counters.planned)})`}
                        />
                    ))}
            </div>
        </div>
    );
};

export default Component;
