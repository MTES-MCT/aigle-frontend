import React, { PropsWithChildren } from 'react';

import LayoutAdmin from '@/components/admin/LayoutAdmin';
import classes from './index.module.scss';

interface ComponentProps {
    title: string;
    // `fr-btn`s side by side, the primary one last; an icon needs `fr-btn--icon-left` on its button
    actions?: React.ReactNode;
    // under the title, e.g. what the page is for
    description?: React.ReactNode;
}

const Component: React.FC<PropsWithChildren<ComponentProps>> = ({ title, actions, description, children }) => {
    return (
        <LayoutAdmin title={title}>
            <div className={classes['top-section']}>
                <div>
                    <h1 className="fr-h3 fr-mb-0">{title}</h1>
                    {description ? <p className="fr-text--sm fr-mb-0 fr-mt-1v">{description}</p> : null}
                </div>
                {actions ? <div className={classes.actions}>{actions}</div> : null}
            </div>
            {children}
        </LayoutAdmin>
    );
};

export default Component;
