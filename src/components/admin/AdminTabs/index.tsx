import React from 'react';

import Tabs from '@/components/dsfr/Tabs';

export interface AdminTab {
    value: string;
    label: string;
    content: React.ReactNode;
}

interface ComponentProps {
    tabs: AdminTab[];
    value: string;
    onChange: (value: string) => void;
    label?: string;
}

// Only the selected panel is mounted: a tab body often owns URL filter params, and several mounted at once
// would overwrite each other's.
const Component: React.FC<ComponentProps> = ({ tabs, value, onChange, label = 'Sections' }) => {
    // a stale or hand-edited ?tab= would otherwise render no panel at all
    const selected = tabs.find((tab) => tab.value === value) ?? tabs[0];

    return (
        <Tabs
            label={label}
            tabs={tabs.map(({ value, label }) => ({ value, label }))}
            value={selected.value}
            onChange={onChange}
        >
            {selected.content}
        </Tabs>
    );
};

export default Component;
