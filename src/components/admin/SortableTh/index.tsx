import React from 'react';

import clsx from 'clsx';

type SortOrder = 'asc' | 'desc';

interface ComponentProps {
    children: React.ReactNode;
    // the API `ordering` value of this column, `-` prefixed when descending
    field: string;
    ordering: string;
    onChange: (ordering: string) => void;
    // numbers and rates read best highest first, names A to Z
    firstOrder?: SortOrder;
}

const ARIA_SORT: Record<SortOrder, 'ascending' | 'descending'> = { asc: 'ascending', desc: 'descending' };

// Clicks cycle through the first order, the other one, then back to the list default (''). DSFR sort button.
const Component: React.FC<ComponentProps> = ({ children, field, ordering, onChange, firstOrder = 'desc' }) => {
    const order: SortOrder | null = ordering === field ? 'asc' : ordering === `-${field}` ? 'desc' : null;
    const toOrdering = (sortOrder: SortOrder) => (sortOrder === 'asc' ? field : `-${field}`);
    const otherOrder: SortOrder = firstOrder === 'asc' ? 'desc' : 'asc';

    let next: string;
    let actionLabel: string;
    if (order === null) {
        next = toOrdering(firstOrder);
        actionLabel = firstOrder === 'asc' ? 'Trier par ordre croissant' : 'Trier par ordre décroissant';
    } else if (order === firstOrder) {
        next = toOrdering(otherOrder);
        actionLabel = otherOrder === 'asc' ? 'Trier par ordre croissant' : 'Trier par ordre décroissant';
    } else {
        next = '';
        actionLabel = 'Retirer le tri';
    }

    return (
        <th scope="col" aria-sort={order ? ARIA_SORT[order] : 'none'}>
            <div className="fr-cell--sort">
                <span>{children}</span>
                <button
                    type="button"
                    className={clsx('fr-btn fr-btn--sm', order ? `fr-btn--sort-${order}` : 'fr-btn--sort')}
                    title={actionLabel}
                    onClick={() => onChange(next)}
                >
                    {actionLabel}
                </button>
            </div>
        </th>
    );
};

export default Component;
