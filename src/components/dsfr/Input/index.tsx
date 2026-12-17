import clsx from 'clsx';
import React, { InputHTMLAttributes, ReactNode, useId } from 'react';

export interface FieldProps {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    // a visual mark only: the form validates, the browser must not block the submit
    withAsterisk?: boolean;
    labelHidden?: boolean;
}

export const FieldLabel: React.FC<
    Pick<FieldProps, 'label' | 'hint' | 'withAsterisk' | 'labelHidden'> & { htmlFor?: string; id?: string }
> = ({ label, hint, withAsterisk, labelHidden, htmlFor, id }) => (
    <label className={clsx('fr-label', labelHidden && 'fr-sr-only')} htmlFor={htmlFor} id={id}>
        {label}
        {withAsterisk ? <span aria-hidden="true"> *</span> : null}
        {hint ? <span className="fr-hint-text">{hint}</span> : null}
    </label>
);

export const FieldMessages: React.FC<{ id: string; error?: ReactNode; valid?: ReactNode }> = ({ id, error, valid }) => (
    <div className="fr-messages-group" id={id} aria-live="polite">
        {error ? <p className="fr-message fr-message--error">{error}</p> : null}
        {!error && valid ? <p className="fr-message fr-message--valid">{valid}</p> : null}
    </div>
);

interface ComponentProps extends InputHTMLAttributes<HTMLInputElement>, FieldProps {
    // e.g. a button attached to the field (`fr-input-wrap--addon`)
    addon?: ReactNode;
    inputClassName?: string;
}

/** The DSFR text input (fr-input-group), its error under the field. */
const Component = React.forwardRef<HTMLInputElement, ComponentProps>(
    (
        {
            label,
            hint,
            error,
            withAsterisk,
            labelHidden,
            addon,
            id,
            className,
            inputClassName,
            disabled,
            ...inputProps
        },
        ref,
    ) => {
        const autoId = useId();
        const inputId = id ?? autoId;
        const messagesId = `${inputId}-messages`;
        const input = (
            <input
                ref={ref}
                className={clsx('fr-input', !!error && 'fr-input--error', inputClassName)}
                id={inputId}
                aria-describedby={messagesId}
                aria-invalid={error ? true : undefined}
                disabled={disabled}
                {...inputProps}
            />
        );

        return (
            <div
                className={clsx(
                    'fr-input-group',
                    !!error && 'fr-input-group--error',
                    disabled && 'fr-input-group--disabled',
                    className,
                )}
            >
                <FieldLabel
                    label={label}
                    hint={hint}
                    withAsterisk={withAsterisk}
                    labelHidden={labelHidden}
                    htmlFor={inputId}
                />
                {addon ? (
                    <div className="fr-input-wrap fr-input-wrap--addon">
                        {input}
                        {addon}
                    </div>
                ) : (
                    input
                )}
                <FieldMessages id={messagesId} error={error} />
            </div>
        );
    },
);
Component.displayName = 'DsfrInput';

export default Component;
