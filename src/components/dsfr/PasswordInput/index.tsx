import clsx from 'clsx';
import React, { InputHTMLAttributes, ReactNode, useId, useState } from 'react';

interface ComponentProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    // under the field, e.g. the « Mot de passe oublié ? » link
    children?: ReactNode;
}

/** The DSFR password field (fr-password); its « Afficher » checkbox, wired by the DSFR JS there, is React state here. */
const Component = React.forwardRef<HTMLInputElement, ComponentProps>(
    ({ label, hint, error, id, className, children, ...inputProps }, ref) => {
        const autoId = useId();
        const inputId = id ?? autoId;
        const messagesId = `${inputId}-messages`;
        const showId = `${inputId}-show`;
        const [shown, setShown] = useState(false);

        return (
            <div className={clsx('fr-password', !!error && 'fr-input-group--error', className)}>
                <label className="fr-label" htmlFor={inputId}>
                    {label}
                    {hint ? <span className="fr-hint-text">{hint}</span> : null}
                </label>
                <div className="fr-input-wrap">
                    <input
                        ref={ref}
                        className={clsx('fr-password__input fr-input', !!error && 'fr-input--error')}
                        id={inputId}
                        type={shown ? 'text' : 'password'}
                        aria-describedby={messagesId}
                        aria-invalid={error ? true : undefined}
                        {...inputProps}
                    />
                </div>
                <div className="fr-messages-group" id={messagesId} aria-live="polite">
                    {error ? <p className="fr-message fr-message--error">{error}</p> : null}
                </div>
                <div className="fr-password__checkbox fr-checkbox-group fr-checkbox-group--sm">
                    <input
                        id={showId}
                        type="checkbox"
                        aria-label="Afficher le mot de passe"
                        checked={shown}
                        onChange={(event) => setShown(event.currentTarget.checked)}
                    />
                    <label className="fr-password__checkbox fr-label" htmlFor={showId}>
                        Afficher
                    </label>
                </div>
                {children}
            </div>
        );
    },
);
Component.displayName = 'DsfrPasswordInput';

export default Component;
