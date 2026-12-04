import clsx from 'clsx';
import React, { PropsWithChildren } from 'react';

import logoImg from '@/assets/logo.png';
import marianneImg from '@/assets/marianne.svg';
import { DEFAULT_ROUTE } from '@/utils/constants';
import { getPageTitle, MAIN_CONTENT_ID } from '@/utils/html';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface ComponentProps extends PropsWithChildren {
    title?: string;
    // the page's h1, at the top of the grey box
    heading?: string;
    // a DSFR notice, at the very top of the page
    notice?: React.ReactNode;
}

// The DSFR login page layout: the content in a grey box, centred.
const Component: React.FC<ComponentProps> = ({ children, title, heading, notice }: ComponentProps) => {
    return (
        <main id={MAIN_CONTENT_ID} className={classes.page}>
            <title>{getPageTitle(title)}</title>
            {notice}
            <div className={clsx('fr-container fr-container--fluid', classes.content)}>
                <div className="fr-grid-row fr-grid-row--center">
                    <div className="fr-col-12 fr-col-md-8 fr-col-lg-6">
                        <Link to={DEFAULT_ROUTE} className={classes.brand} title="Accueil - Aigle">
                            <img className={classes.marianne} src={marianneImg} alt="République française" />
                            <img className={classes.logo} src={logoImg} alt="Aigle" />
                        </Link>
                        <div
                            className={clsx(
                                'fr-container fr-background-alt--grey fr-px-md-0 fr-py-10v fr-py-md-14v',
                                classes.box,
                            )}
                        >
                            <div className="fr-grid-row fr-grid-row--center">
                                <div className="fr-col-12 fr-col-md-9 fr-col-lg-8">
                                    {heading ? <h1 className="fr-h3 fr-mb-3w">{heading}</h1> : null}
                                    {children}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
};

export default Component;
