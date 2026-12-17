import React, { PropsWithChildren } from 'react';

import LayoutAdmin from '@/components/admin/LayoutAdmin';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface ComponentProps {
    backText: string;
    backUrl: string;
    title?: string;
    // full page width, for a form holding a table or a map
    wide?: boolean;
}

// The back link keeps the list's filters (`buildPath`): a real link, so it opens in a new tab too.
const Component: React.FC<PropsWithChildren<ComponentProps>> = ({
    backText,
    backUrl,
    title,
    wide = false,
    children,
}) => {
    const { buildPath } = useFilterNavigation();

    return (
        <LayoutAdmin title={title}>
            <div className={wide ? undefined : classes.form}>
                {/* in a paragraph: the link is inline, a margin on it would be ignored */}
                <p className="fr-mb-3w">
                    <Link className="fr-link fr-icon-arrow-left-line fr-link--icon-left" to={buildPath(backUrl)}>
                        {backText}
                    </Link>
                </p>
                {children}
            </div>
        </LayoutAdmin>
    );
};

export default Component;
