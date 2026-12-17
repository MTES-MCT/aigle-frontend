import Accordion from '@/components/dsfr/Accordion';
import React, { PropsWithChildren, useState } from 'react';
import classes from './index.module.scss';

interface ComponentProps extends PropsWithChildren {
    // the filter differs from the list default: said on the closed accordion
    active?: boolean;
    defaultExpanded?: boolean;
    title?: string;
}

/** The filters of an admin list: a DSFR accordion, its fields in a grid of columns. */
const Component: React.FC<ComponentProps> = ({
    active = false,
    defaultExpanded = false,
    title = 'Filtres',
    children,
}) => {
    const [expanded, setExpanded] = useState(defaultExpanded);

    return (
        <div className={classes.filters}>
            <Accordion
                titleAs="h2"
                expanded={expanded}
                onToggle={setExpanded}
                title={
                    <span className={classes.title}>
                        <span className="fr-icon-filter-line fr-icon--sm" aria-hidden="true" />
                        {title}
                        {active ? (
                            <span className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon">Actifs</span>
                        ) : null}
                    </span>
                }
            >
                <div className={classes.grid}>{children}</div>
            </Accordion>
        </div>
    );
};

export default Component;
