import { FieldLabel, FieldMessages, FieldProps } from '@/components/dsfr/Input';
import clsx from 'clsx';
import React, { ReactNode, TextareaHTMLAttributes, useId } from 'react';

interface ComponentProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldProps {
    // shown under the field, e.g. a character count
    footer?: ReactNode;
}

/** The DSFR textarea: an `fr-input` textarea in an `fr-input-group`. */
const Component = React.forwardRef<HTMLTextAreaElement, ComponentProps>(
    ({ label, hint, error, withAsterisk, labelHidden, footer, id, className, disabled, rows = 4, ...props }, ref) => {
        const autoId = useId();
        const inputId = id ?? autoId;
        const messagesId = `${inputId}-messages`;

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
                <textarea
                    ref={ref}
                    className={clsx('fr-input', !!error && 'fr-input--error')}
                    id={inputId}
                    rows={rows}
                    aria-describedby={messagesId}
                    aria-invalid={error ? true : undefined}
                    disabled={disabled}
                    {...props}
                />
                {footer}
                <FieldMessages id={messagesId} error={error} />
            </div>
        );
    },
);
Component.displayName = 'DsfrTextarea';

export default Component;
