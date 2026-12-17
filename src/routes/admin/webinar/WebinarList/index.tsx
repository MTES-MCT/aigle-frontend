import React from 'react';

import { webinarEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import DataTable from '@/components/DataTable';
import Input from '@/components/dsfr/Input';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { Webinar } from '@/models/help-center';
import { formatDateOnly } from '@/utils/format';
import isEqual from 'lodash/isEqual';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface DataFilter {
    q: string;
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
};

const WEBINAR_LINKS: { key: keyof Pick<Webinar, 'registrationUrl' | 'visioUrl' | 'replayUrl'>; label: string }[] = [
    { key: 'registrationUrl', label: 'Inscription' },
    { key: 'visioUrl', label: 'Visio' },
    { key: 'replayUrl', label: 'Replay' },
];

const Component: React.FC = () => {
    const { navigate, buildPath } = useFilterNavigation();
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    return (
        <LayoutAdminBase
            title="Liste des webinaires"
            actions={
                <Link
                    className="fr-btn fr-btn--icon-left fr-icon-calendar-event-line"
                    to={buildPath('/admin/webinars/form')}
                >
                    Ajouter un webinaire
                </Link>
            }
        >
            <DataTable<Webinar, DataFilter>
                endpoint={webinarEndpoints.list}
                showCopyUuidCol
                filter={filter}
                caption="Webinaires"
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher un webinaire"
                            type="search"
                            placeholder="Titre"
                            value={filter.q}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    q: value,
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="date">
                        Date
                    </th>,
                    <th scope="col" key="timeSlot">
                        Horaire (Paris)
                    </th>,
                    <th scope="col" key="title">
                        Titre
                    </th>,
                    <th scope="col" key="links">
                        Liens
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: Webinar) => formatDateOnly(item.date),
                    (item: Webinar) => (item.startTime && item.endTime ? `${item.startTime} – ${item.endTime}` : '-'),
                    (item: Webinar) => item.title,
                    (item: Webinar) => (
                        <ul className={classes.links}>
                            {WEBINAR_LINKS.filter(({ key }) => item[key]).map(({ key, label }) => (
                                <li key={key}>
                                    <p className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon">{label}</p>
                                </li>
                            ))}
                        </ul>
                    ),
                ]}
                onItemClick={({ uuid }) => navigate(`/admin/webinars/form/${uuid}`)}
            />
        </LayoutAdminBase>
    );
};

export default Component;
