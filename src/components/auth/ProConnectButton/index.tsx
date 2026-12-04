import clsx from 'clsx';
import React from 'react';

import classes from './index.module.scss';

interface ComponentProps {
    onClick: () => void;
    disabled?: boolean;
    className?: string;
}

// The DSFR FranceConnect button with the ProConnect label and logo (partenaires.proconnect.gouv.fr).
const Component: React.FC<ComponentProps> = ({ onClick, disabled, className }) => (
    <div className={clsx('fr-connect-group', className)}>
        <button type="button" className={clsx('fr-connect', classes.button)} onClick={onClick} disabled={disabled}>
            <span className="fr-connect__login">S’identifier avec</span>
            <span className="fr-connect__brand">ProConnect</span>
        </button>
        <p>
            <a
                href="https://www.proconnect.gouv.fr/"
                target="_blank"
                rel="noopener noreferrer"
                title="Qu’est-ce que ProConnect ? - nouvelle fenêtre"
            >
                Qu’est-ce que ProConnect ?
            </a>
        </p>
    </div>
);

export default Component;
