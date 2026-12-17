import clsx from 'clsx';
import React, { ReactNode, useId } from 'react';

interface ComponentProps {
    label: ReactNode;
    // under the label, inside it: read with it
    hint?: ReactNode;
    checked: boolean;
    // also accepts the Mantine form handler (`getInputProps(path, { type: 'checkbox' })`), which takes the boolean
    onChange: (checked: boolean) => void;
    className?: string;
    disabled?: boolean;
    error?: ReactNode;
    size?: 'sm' | 'md';
    // the input's own accessible name, when the visible label is elsewhere (a table row)
    ariaLabel?: string;
    labelHidden?: boolean;
}

// The input must stay the immediate previous sibling of the label: every DSFR checkbox
// rule is written as `input[type=checkbox] + label`.
const Component: React.FC<ComponentProps> = ({
    label,
    hint,
    checked,
    onChange,
    className,
    disabled,
    error,
    size = 'md',
    ariaLabel,
    labelHidden = false,
}: ComponentProps) => {
    const id = `checkbox-${useId()}`;

    return (
        <div
            className={clsx(
                'fr-checkbox-group',
                size === 'sm' && 'fr-checkbox-group--sm',
                !!error && 'fr-checkbox-group--error',
                className,
            )}
        >
            <input
                type="checkbox"
                id={id}
                name={id}
                checked={checked}
                disabled={disabled}
                aria-label={ariaLabel}
                aria-describedby={error ? `${id}-messages` : undefined}
                onChange={(event) => onChange(event.currentTarget.checked)}
            />
            <label className="fr-label" htmlFor={id}>
                {labelHidden ? <span className="fr-sr-only">{label}</span> : label}
                {hint ? <span className="fr-hint-text">{hint}</span> : null}
            </label>
            {error ? (
                <div className="fr-messages-group" id={`${id}-messages`} aria-live="polite">
                    <p className="fr-message fr-message--error">{error}</p>
                </div>
            ) : null}
        </div>
    );
};

export default Component;
