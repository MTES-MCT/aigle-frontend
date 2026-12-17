import MultiAutocomplete from '@/components/dsfr/MultiAutocomplete';
import { SuggestionOption } from '@/components/dsfr/SuggestionsPopup';
import { normalizeText } from '@/utils/string';
import React, { ReactNode, useMemo, useState } from 'react';

interface ComponentProps {
    label: string;
    options: SuggestionOption[];
    value?: string[] | null;
    // the Mantine MultiSelect contract, so `form.getInputProps` plugs in
    onChange?: (value: string[]) => void;
    hint?: ReactNode;
    error?: ReactNode;
    withAsterisk?: boolean;
    placeholder?: string;
    disabled?: boolean;
    emptyText?: string;
    loading?: boolean;
    // called with the search text, for options fetched from the API
    onSearchChange?: (search: string) => void;
    className?: string;
    // the search text stays after a pick
    keepSearchOnSelect?: boolean;
    // as the Mantine MultiSelect did: the list stays open after a pick (false closes it)
    keepOpenOnSelect?: boolean;
}

/**
 * Pick several values among a known list: the DSFR dismissible tags over a searchable field
 * (`MultiAutocomplete`), filtered here on the label, accents and case ignored.
 */
const Component: React.FC<ComponentProps> = ({
    label,
    options,
    value,
    onChange,
    hint,
    error,
    withAsterisk,
    placeholder = 'Rechercher…',
    disabled,
    emptyText = 'Aucun résultat',
    loading,
    onSearchChange,
    className,
    keepSearchOnSelect = false,
    keepOpenOnSelect = true,
}: ComponentProps) => {
    const [search, setSearch] = useState('');
    const values = useMemo(() => value ?? [], [value]);
    const optionsByValue = useMemo(() => new Map(options.map((option) => [option.value, option])), [options]);
    const selected = values.map((v) => optionsByValue.get(v) ?? { value: v, label: v });
    const filtered = useMemo(() => {
        const needle = normalizeText(search.trim());
        return needle ? options.filter((option) => normalizeText(option.label).includes(needle)) : options;
    }, [options, search]);

    return (
        <MultiAutocomplete
            label={label}
            hint={hint}
            error={error}
            withAsterisk={withAsterisk}
            search={search}
            options={filtered}
            selected={selected}
            placeholder={placeholder}
            disabled={disabled}
            loading={loading}
            emptyText={emptyText}
            className={className}
            openOnFocus
            keepSearchOnSelect={keepSearchOnSelect}
            keepOpenOnSelect={keepOpenOnSelect}
            onSearchChange={(next) => {
                setSearch(next);
                onSearchChange?.(next);
            }}
            onSelect={(option) => onChange?.([...values, option.value])}
            onRemove={(removed) => onChange?.(values.filter((v) => v !== removed))}
        />
    );
};

export default Component;
