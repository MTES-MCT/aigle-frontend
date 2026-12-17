import React from 'react';

import Tooltip from '@/components/dsfr/Tooltip';
import { DEFAULT_DATETIME_FORMAT, DEFAULT_DATE_FORMAT } from '@/utils/constants';
import { format } from 'date-fns';
import classes from './index.module.scss';

interface ComponentProps {
    // an ISO date-time
    date: string;
    // the time in a tooltip, the date in the cell
    withTime?: boolean;
}

/** A date-time in an admin table: the day, the time in a DSFR tooltip (focusable, so keyboard users get it). */
const Component: React.FC<ComponentProps> = ({ date, withTime = true }) => {
    const day = format(date, DEFAULT_DATE_FORMAT);

    if (!withTime) {
        return <time dateTime={date}>{day}</time>;
    }

    return (
        <Tooltip label={format(date, DEFAULT_DATETIME_FORMAT)}>
            <time dateTime={date} tabIndex={0} className={classes.date}>
                {day}
            </time>
        </Tooltip>
    );
};

export default Component;
