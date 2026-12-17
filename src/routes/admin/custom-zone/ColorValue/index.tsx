import React from 'react';

import classes from './index.module.scss';

/** A colour in an admin table: its swatch, then its hex code. */
const Component: React.FC<{ color: string | null | undefined }> = ({ color }) => (
    <span className={classes.value}>
        <span className={classes.swatch} style={{ backgroundColor: color ?? 'transparent' }} aria-hidden="true" />
        <span className={classes.code}>{color}</span>
    </span>
);

export default Component;
