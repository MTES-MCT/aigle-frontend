import Tooltip from '@/components/dsfr/Tooltip';
import clsx from 'clsx';
import React, { useEffect, useRef, useState } from 'react';

interface ComponentProps {
    value: string;
    // what is copied, e.g. « l’identifiant »
    label?: string;
    // the tooltip before the copy (defaults to the value itself)
    tooltip?: string;
    className?: string;
}

/** A DSFR icon-only tertiary button copying a value, « Copié » in its tooltip for two seconds. */
const Component: React.FC<ComponentProps> = ({ value, label = 'l’identifiant', tooltip, className }) => {
    const [copied, setCopied] = useState(false);
    const timer = useRef<number>();

    useEffect(() => () => window.clearTimeout(timer.current), []);

    return (
        <Tooltip label={copied ? 'Copié' : tooltip ?? value}>
            <button
                type="button"
                className={clsx(
                    'fr-btn fr-btn--tertiary-no-outline fr-btn--sm',
                    copied ? 'fr-icon-check-line' : 'fr-icon-clipboard-line',
                    className,
                )}
                onClick={(event) => {
                    event.stopPropagation();
                    void navigator.clipboard?.writeText(value);
                    setCopied(true);
                    window.clearTimeout(timer.current);
                    timer.current = window.setTimeout(() => setCopied(false), 2000);
                }}
            >
                {`Copier ${label}`}
            </button>
        </Tooltip>
    );
};

export default Component;
