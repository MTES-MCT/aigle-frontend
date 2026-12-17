import React, { PropsWithChildren } from 'react';

import classes from './index.module.scss';

/**
 * The buttons closing an admin form, right-aligned DSFR button group: the secondary ones first, the submit last
 * (each child is one `fr-btn`; an icon button also needs `fr-btn--icon-left`).
 */
const Component: React.FC<PropsWithChildren> = ({ children }) => (
    <ul
        className={`fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-btns-group--icon-left ${classes.actions}`}
    >
        {React.Children.toArray(children)
            .filter(Boolean)
            .map((child, index) => (
                <li key={index}>{child}</li>
            ))}
    </ul>
);

export default Component;
