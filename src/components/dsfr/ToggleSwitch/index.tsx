import clsx from 'clsx';
import React, { ReactNode, useId } from 'react';

interface ComponentProps {
    label: ReactNode;
    // under the label, read with it by screen readers
    hint?: ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
    className?: string;
}

// The DSFR toggle (`fr-toggle`): every rule is written as `input ~ .fr-toggle__label`, keep the order.
const Component: React.FC<ComponentProps> = ({ label, hint, checked, onChange, className }: ComponentProps) => {
    const id = `toggle-${useId()}`;

    return (
        <div className={clsx('fr-toggle', className)}>
            <input
                type="checkbox"
                className="fr-toggle__input"
                id={id}
                checked={checked}
                aria-describedby={hint ? `${id}-hint` : undefined}
                onChange={(event) => onChange(event.currentTarget.checked)}
            />
            <label className="fr-toggle__label" htmlFor={id}>
                {label}
            </label>
            {hint ? (
                <p className="fr-hint-text" id={`${id}-hint`}>
                    {hint}
                </p>
            ) : null}
        </div>
    );
};

export default Component;
