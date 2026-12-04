import React from 'react';

import Tooltip from '@/components/dsfr/Tooltip';
import clsx from 'clsx';

interface ComponentProps {
    // what the bin does: its tooltip, and its accessible name unless `name` says more
    label: string;
    // the accessible name when the label alone would not tell two bins apart (one per card)
    name?: string;
    // beside the small buttons of a card, without the outline of the one beside a bar's button
    small?: boolean;
    disabled?: boolean;
    onClick: () => void;
}

/** A DSFR icon button, the bin, set beside the main button: what it does shows on hover and focus. */
const Component: React.FC<ComponentProps> = ({
    label,
    name,
    small = false,
    disabled = false,
    onClick,
}: ComponentProps) => (
    <Tooltip label={label}>
        <button
            type="button"
            className={clsx(
                'fr-btn fr-icon-delete-line',
                small ? 'fr-btn--sm fr-btn--tertiary-no-outline' : 'fr-btn--tertiary',
            )}
            disabled={disabled}
            onClick={onClick}
        >
            {name ?? label}
        </button>
    </Tooltip>
);

export default Component;
