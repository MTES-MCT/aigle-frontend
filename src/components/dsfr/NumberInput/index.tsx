import Input from '@/components/dsfr/Input';
import React, { InputHTMLAttributes, ReactNode } from 'react';

type NumberValue = number | '';

interface ComponentProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'type'> {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    withAsterisk?: boolean;
    labelHidden?: boolean;
    value?: number | string | null;
    defaultValue?: number | string | null;
    // the Mantine NumberInput contract, so `form.getInputProps` plugs in: a number, or '' when emptied
    onChange?: (value: NumberValue) => void;
    // integers only (`step` 1, no decimal separator accepted)
    allowDecimal?: boolean;
}

const toInputValue = (value: number | string | null | undefined) =>
    value === null || value === undefined ? '' : value;

/** A DSFR text input of type number, giving numbers back as the Mantine NumberInput did. */
const Component = React.forwardRef<HTMLInputElement, ComponentProps>(
    ({ value, defaultValue, onChange, allowDecimal = true, step, ...props }, ref) => (
        <Input
            ref={ref}
            type="number"
            inputMode={allowDecimal ? 'decimal' : 'numeric'}
            step={step ?? (allowDecimal ? 'any' : 1)}
            {...(value !== undefined ? { value: toInputValue(value) } : {})}
            {...(defaultValue !== undefined ? { defaultValue: toInputValue(defaultValue) } : {})}
            onChange={(event) => {
                const raw = event.currentTarget.value;
                const parsed = raw === '' ? '' : Number(raw);
                onChange?.(parsed === '' || Number.isNaN(parsed) ? '' : parsed);
            }}
            {...props}
        />
    ),
);
Component.displayName = 'DsfrNumberInput';

export default Component;
