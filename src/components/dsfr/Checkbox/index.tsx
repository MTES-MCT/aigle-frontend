import clsx from 'clsx';
import React, { ReactNode, useId } from 'react';

interface ComponentProps {
    label: ReactNode;
    // under the label, inside it: read with it
    hint?: ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
    className?: string;
}

// The input must stay the immediate previous sibling of the label: every DSFR checkbox
// rule is written as `input[type=checkbox] + label`.
const Component: React.FC<ComponentProps> = ({ label, hint, checked, onChange, className }: ComponentProps) => {
    const id = `checkbox-${useId()}`;

    return (
        <div className={clsx('fr-checkbox-group', className)}>
            <input
                type="checkbox"
                id={id}
                name={id}
                checked={checked}
                onChange={(event) => onChange(event.currentTarget.checked)}
            />
            <label className="fr-label" htmlFor={id}>
                {label}
                {hint ? <span className="fr-hint-text">{hint}</span> : null}
            </label>
        </div>
    );
};

export default Component;
