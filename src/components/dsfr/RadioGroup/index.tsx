import clsx from 'clsx';
import { ReactNode, useId } from 'react';
import classes from './index.module.scss';

export interface RadioOption<T extends string> {
    value: T;
    label: ReactNode;
    hint?: ReactNode;
    // beside the label, outside it: a « ? » button cannot sit in a label
    aside?: ReactNode;
    disabled?: boolean;
}

interface ComponentProps<T extends string> {
    legend: ReactNode;
    // under the legend
    hint?: ReactNode;
    // beside the legend, outside it
    legendAside?: ReactNode;
    value: T;
    options: RadioOption<T>[];
    inline?: boolean;
    onChange: (value: T) => void;
    className?: string;
}

/**
 * The DSFR « Boutons radio »: a fieldset whose legend names the choice. The input stays the immediate previous
 * sibling of its label: every DSFR radio rule is written as `input[type=radio] + label`.
 */
const Component = <T extends string>({
    legend,
    hint,
    legendAside,
    value,
    options,
    inline = false,
    onChange,
    className,
}: ComponentProps<T>) => {
    const id = `radio-group-${useId()}`;

    return (
        <fieldset className={clsx('fr-fieldset', classes.fieldset, className)} aria-labelledby={`${id}-legend`}>
            <legend className={clsx('fr-fieldset__legend', classes.legend)} id={`${id}-legend`}>
                <span className={classes['legend-row']}>
                    {legend}
                    {legendAside}
                </span>
                {hint ? <span className="fr-hint-text">{hint}</span> : null}
            </legend>
            {options.map((option) => (
                <div
                    key={option.value}
                    className={clsx('fr-fieldset__element', inline && 'fr-fieldset__element--inline')}
                >
                    <div className={clsx('fr-radio-group', option.aside ? classes['with-aside'] : null)}>
                        <input
                            type="radio"
                            id={`${id}-${option.value}`}
                            name={id}
                            value={option.value}
                            checked={value === option.value}
                            disabled={option.disabled}
                            onChange={() => onChange(option.value)}
                        />
                        <label className="fr-label" htmlFor={`${id}-${option.value}`}>
                            {option.label}
                            {option.hint ? <span className="fr-hint-text">{option.hint}</span> : null}
                        </label>
                        {option.aside}
                    </div>
                </div>
            ))}
        </fieldset>
    );
};

export default Component;
