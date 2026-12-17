import clsx from 'clsx';
import { ReactNode, useId } from 'react';

export interface SegmentedOption<T extends string> {
    value: T;
    label: string;
    icon?: string;
}

interface ComponentProps<T extends string> {
    legend: ReactNode;
    legendHidden?: boolean;
    value: T;
    options: SegmentedOption<T>[];
    onChange: (value: T) => void;
    size?: 'sm' | 'md';
    disabled?: boolean;
    className?: string;
}

/** The DSFR « Contrôle segmenté » (`fr-segmented`): radios drawn as one bar of buttons. */
const Component = <T extends string>({
    legend,
    legendHidden = false,
    value,
    options,
    onChange,
    size = 'md',
    disabled,
    className,
}: ComponentProps<T>) => {
    const id = `segmented-${useId()}`;

    return (
        <fieldset
            className={clsx(
                'fr-segmented',
                size === 'sm' && 'fr-segmented--sm',
                legendHidden && 'fr-segmented--no-legend',
                className,
            )}
            disabled={disabled}
        >
            <legend className={clsx('fr-segmented__legend', legendHidden && 'fr-sr-only')}>{legend}</legend>
            <div className="fr-segmented__elements">
                {options.map((option) => (
                    <div key={option.value} className="fr-segmented__element">
                        <input
                            type="radio"
                            id={`${id}-${option.value}`}
                            name={id}
                            value={option.value}
                            checked={value === option.value}
                            onChange={() => onChange(option.value)}
                        />
                        <label className={clsx('fr-label', option.icon)} htmlFor={`${id}-${option.value}`}>
                            {option.label}
                        </label>
                    </div>
                ))}
            </div>
        </fieldset>
    );
};

export default Component;
