import clsx from 'clsx';
import { ReactNode, useId } from 'react';

export interface CheckboxGroupOption<T extends string> {
    value: T;
    label: ReactNode;
    hint?: ReactNode;
    disabled?: boolean;
}

interface ComponentProps<T extends string> {
    legend: ReactNode;
    hint?: ReactNode;
    value: T[];
    options: CheckboxGroupOption<T>[];
    // the checked values in the options' order
    onChange: (value: T[]) => void;
    inline?: boolean;
    size?: 'sm' | 'md';
    error?: ReactNode;
    className?: string;
}

/** DSFR checkboxes in a fieldset whose legend names the choice. */
const Component = <T extends string>({
    legend,
    hint,
    value,
    options,
    onChange,
    inline = false,
    size = 'md',
    error,
    className,
}: ComponentProps<T>) => {
    const id = `checkbox-group-${useId()}`;

    return (
        <fieldset
            className={clsx('fr-fieldset', !!error && 'fr-fieldset--error', className)}
            aria-labelledby={`${id}-legend`}
        >
            <legend className="fr-fieldset__legend fr-text--regular" id={`${id}-legend`}>
                {legend}
                {hint ? <span className="fr-hint-text">{hint}</span> : null}
            </legend>
            {options.map((option) => (
                <div
                    key={option.value}
                    className={clsx('fr-fieldset__element', inline && 'fr-fieldset__element--inline')}
                >
                    <div className={clsx('fr-checkbox-group', size === 'sm' && 'fr-checkbox-group--sm')}>
                        <input
                            type="checkbox"
                            id={`${id}-${option.value}`}
                            name={id}
                            value={option.value}
                            disabled={option.disabled}
                            checked={value.includes(option.value)}
                            onChange={(event) => {
                                const checked = event.currentTarget.checked;
                                onChange(
                                    options
                                        .map((o) => o.value)
                                        .filter((v) => (v === option.value ? checked : value.includes(v))),
                                );
                            }}
                        />
                        <label className="fr-label" htmlFor={`${id}-${option.value}`}>
                            {option.label}
                            {option.hint ? <span className="fr-hint-text">{option.hint}</span> : null}
                        </label>
                    </div>
                </div>
            ))}
            {error ? (
                <div className="fr-messages-group" aria-live="polite">
                    <p className="fr-message fr-message--error">{error}</p>
                </div>
            ) : null}
        </fieldset>
    );
};

export default Component;
