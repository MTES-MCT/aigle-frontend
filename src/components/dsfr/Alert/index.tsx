import clsx from 'clsx';
import React, { PropsWithChildren, ReactNode } from 'react';

export type AlertType = 'info' | 'success' | 'warning' | 'error';

interface ComponentProps extends PropsWithChildren {
    type?: AlertType;
    title?: ReactNode;
    // the DSFR small alert: no title, the text beside the icon
    small?: boolean;
    onClose?: () => void;
    className?: string;
    titleAs?: 'h2' | 'h3' | 'h4' | 'p';
    // error and success messages that appear after an action are announced
    role?: 'alert' | 'status';
}

/** The DSFR alert (`fr-alert`). Children are its description: paragraphs, lists, links. */
const Component: React.FC<ComponentProps> = ({
    type = 'info',
    title,
    small = false,
    onClose,
    className,
    titleAs: TitleTag = 'h3',
    role,
    children,
}: ComponentProps) => (
    <div className={clsx('fr-alert', `fr-alert--${type}`, small && 'fr-alert--sm', className)} role={role}>
        {title && !small ? <TitleTag className="fr-alert__title">{title}</TitleTag> : null}
        {typeof children === 'string' ? <p>{children}</p> : children}
        {onClose ? (
            <button type="button" className="fr-btn--close fr-btn" title="Masquer le message" onClick={onClose}>
                Masquer le message
            </button>
        ) : null}
    </div>
);

export default Component;
