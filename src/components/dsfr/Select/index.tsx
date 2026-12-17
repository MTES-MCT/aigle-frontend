import { FieldLabel, FieldMessages } from '@/components/dsfr/Input';
import clsx from 'clsx';
import React, { ReactNode, useId } from 'react';

export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
}

interface ComponentProps {
    label: ReactNode;
    // null (a Mantine form field not set yet) shows the placeholder
    value?: string | null;
    defaultValue?: string | null;
    options: SelectOption[];
    // also accepts the Mantine form handler, which takes the raw value
    onChange?: (value: string) => void;
    onFocus?: React.FocusEventHandler<HTMLSelectElement>;
    onBlur?: React.FocusEventHandler<HTMLSelectElement>;
    labelHidden?: boolean;
    className?: string;
    hint?: ReactNode;
    error?: ReactNode;
    withAsterisk?: boolean;
    disabled?: boolean;
    // the DSFR empty first option (« Sélectionner une option »), not selectable again once a value is picked
    placeholder?: string;
    id?: string;
    name?: string;
}

// The native DSFR select (`fr-select-group`).
const Component: React.FC<ComponentProps> = ({
    label,
    value,
    defaultValue,
    options,
    onChange,
    onFocus,
    onBlur,
    labelHidden = false,
    className,
    hint,
    error,
    withAsterisk,
    disabled,
    placeholder,
    id: idProp,
    name,
}: ComponentProps) => {
    const autoId = `select-${useId()}`;
    const id = idProp ?? autoId;
    const messagesId = `${id}-messages`;
    const hasMessages = error !== undefined;

    return (
        <div
            className={clsx(
                'fr-select-group',
                !!error && 'fr-select-group--error',
                disabled && 'fr-select-group--disabled',
                className,
            )}
        >
            <FieldLabel label={label} hint={hint} withAsterisk={withAsterisk} labelHidden={labelHidden} htmlFor={id} />
            <select
                className={clsx('fr-select', !!error && 'fr-select--error')}
                id={id}
                name={name}
                disabled={disabled}
                aria-describedby={hasMessages ? messagesId : undefined}
                aria-invalid={error ? true : undefined}
                {...(value !== undefined ? { value: value ?? '' } : {})}
                {...(defaultValue !== undefined ? { defaultValue: defaultValue ?? '' } : {})}
                onChange={(event) => onChange?.(event.currentTarget.value)}
                onFocus={onFocus}
                onBlur={onBlur}
            >
                {placeholder !== undefined ? (
                    <option value="" disabled hidden={!!value}>
                        {placeholder}
                    </option>
                ) : null}
                {options.map((option) => (
                    <option key={option.value} value={option.value} disabled={option.disabled}>
                        {option.label}
                    </option>
                ))}
            </select>
            {hasMessages ? <FieldMessages id={messagesId} error={error} /> : null}
        </div>
    );
};

export default Component;
