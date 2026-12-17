import clsx from 'clsx';
import React from 'react';
import classes from './index.module.scss';

interface ComponentProps {
    // read by screen readers, and shown beside the spinner when `labelShown`
    label?: string;
    labelShown?: boolean;
    size?: 'sm' | 'md';
    // centred in a block of its own, as a page or table placeholder
    block?: boolean;
    className?: string;
}

/** DSFR ships no spinner: a blue France ring, still under `prefers-reduced-motion`. */
const Component: React.FC<ComponentProps> = ({
    label = 'Chargement…',
    labelShown = false,
    size = 'md',
    block = false,
    className,
}: ComponentProps) => (
    <span
        className={clsx(classes.loader, size === 'sm' && classes.sm, block && classes.block, className)}
        role="status"
    >
        <span className={classes.ring} aria-hidden="true" />
        <span className={labelShown ? classes.label : 'fr-sr-only'}>{label}</span>
    </span>
);

export default Component;
