import clsx from 'clsx';
import React, { InputHTMLAttributes, ReactNode, useId } from 'react';

interface ComponentProps extends InputHTMLAttributes<HTMLInputElement> {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
}

/** The DSFR text input (fr-input-group), its error under the field. */
const Component = React.forwardRef<HTMLInputElement, ComponentProps>(
    ({ label, hint, error, id, className, ...inputProps }, ref) => {
        const autoId = useId();
        const inputId = id ?? autoId;
        const messagesId = `${inputId}-messages`;

        return (
            <div className={clsx('fr-input-group', !!error && 'fr-input-group--error', className)}>
                <label className="fr-label" htmlFor={inputId}>
                    {label}
                    {hint ? <span className="fr-hint-text">{hint}</span> : null}
                </label>
                <input
                    ref={ref}
                    className={clsx('fr-input', !!error && 'fr-input--error')}
                    id={inputId}
                    aria-describedby={messagesId}
                    aria-invalid={error ? true : undefined}
                    {...inputProps}
                />
                <div className="fr-messages-group" id={messagesId} aria-live="polite">
                    {error ? <p className="fr-message fr-message--error">{error}</p> : null}
                </div>
            </div>
        );
    },
);
Component.displayName = 'DsfrInput';

export default Component;
