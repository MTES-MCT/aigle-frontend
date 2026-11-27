import React, { ReactNode } from 'react';

import Tooltip from '@/components/dsfr/Tooltip';
import { trackEventOnce } from '@/utils/matomo';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import clsx from 'clsx';
import classes from './index.module.scss';

interface ComponentProps {
    // the button's accessible name, e.g. « Définition : Risque fort »
    label: string;
    children: ReactNode;
    // Matomo name of the help shown, sent once a session
    trackingName: string;
    className?: string;
}

// The DSFR « ? » button: its bubble shows on hover and on focus.
const Component: React.FC<ComponentProps> = ({ label, children, trackingName, className }: ComponentProps) => {
    const track = () => trackEventOnce(TRACKING_CATEGORIES.controlPlan, 'Aide affichée', trackingName);

    return (
        <Tooltip label={<span className={classes.content}>{children}</span>}>
            <button
                type="button"
                className={clsx('fr-btn--tooltip fr-btn', classes.button, className)}
                onMouseEnter={track}
                onFocus={track}
            >
                {label}
            </button>
        </Tooltip>
    );
};

export default Component;
