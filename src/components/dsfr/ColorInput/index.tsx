import { FieldLabel, FieldMessages } from '@/components/dsfr/Input';
import clsx from 'clsx';
import React, { ReactNode, useId } from 'react';
import classes from './index.module.scss';

interface ComponentProps {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    withAsterisk?: boolean;
    value?: string | null;
    // the Mantine ColorInput contract: the hex string
    onChange?: (value: string) => void;
    onFocus?: React.FocusEventHandler<HTMLInputElement>;
    onBlur?: React.FocusEventHandler<HTMLInputElement>;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

/**
 * A DSFR text input holding the hex code, the native colour picker as its addon. The code stays editable
 * by hand (paste from a style guide); the picker only reads a full #rrggbb value.
 */
const Component: React.FC<ComponentProps> = ({
    label,
    hint,
    error,
    withAsterisk,
    value,
    onChange,
    onFocus,
    onBlur,
    placeholder = '#000000',
    disabled,
    className,
}: ComponentProps) => {
    const id = `color-${useId()}`;
    const messagesId = `${id}-messages`;
    const text = value ?? '';
    const pickerValue = HEX_RE.test(text) ? text.toLowerCase() : '#000000';

    return (
        <div
            className={clsx(
                'fr-input-group',
                !!error && 'fr-input-group--error',
                disabled && 'fr-input-group--disabled',
                className,
            )}
        >
            <FieldLabel label={label} hint={hint} withAsterisk={withAsterisk} htmlFor={id} />
            <div className={clsx('fr-input-wrap', classes.wrap)}>
                <span
                    className={classes.swatch}
                    style={{ backgroundColor: HEX_RE.test(text) ? text : 'transparent' }}
                    aria-hidden="true"
                />
                <input
                    id={id}
                    className={clsx('fr-input', classes.input, !!error && 'fr-input--error')}
                    type="text"
                    value={text}
                    placeholder={placeholder}
                    spellCheck={false}
                    autoComplete="off"
                    disabled={disabled}
                    aria-describedby={messagesId}
                    aria-invalid={error ? true : undefined}
                    onChange={(event) => onChange?.(event.currentTarget.value)}
                    onFocus={onFocus}
                    onBlur={onBlur}
                />
                <label className={classes.picker} title="Choisir dans la palette">
                    <span className="fr-sr-only">Choisir dans la palette</span>
                    <input
                        type="color"
                        value={pickerValue}
                        disabled={disabled}
                        onChange={(event) => onChange?.(event.currentTarget.value)}
                    />
                    <span className="fr-icon-palette-line" aria-hidden="true" />
                </label>
            </div>
            <FieldMessages id={messagesId} error={error} />
        </div>
    );
};

export default Component;
