import React, { useMemo } from 'react';

import AdminFilters from '@/components/admin/AdminFilters';
import AdminTabs, { AdminTab } from '@/components/admin/AdminTabs';
import LayoutAdminBase from '@/components/admin/LayoutAdminBase';
import DataTable from '@/components/DataTable';
import Input from '@/components/dsfr/Input';
import Tooltip from '@/components/dsfr/Tooltip';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import { CollectivityType, GeoCollectivity, collectivityTypes } from '@/models/geo/_common';
import GeoParentFilter from '@/routes/admin/collectivite/CollectiviteList/GeoParentFilter';
import {
    TypeChangeRateCell,
    TypeChangeRateFooter,
    TypeChangeRateHeader,
} from '@/routes/admin/collectivite/CollectiviteList/TypeChangeRate';
import {
    TYPE_CHANGE_COLLECTIVITY_TYPES,
    TypeChangeCollectivityType,
    useTypeChangeRates,
} from '@/routes/admin/collectivite/CollectiviteList/useTypeChangeRates';
import { COLLECTIVITY_TYPES_ENDPOINTS_MAP } from '@/utils/constants';
import classes from './index.module.scss';

// A collectivity type usable as a parent filter — every level but the deepest one.
type ParentType = Exclude<CollectivityType, 'commune'>;

const PARENT_FILTER_CONFIG = {
    region: { key: 'regionsUuids', label: 'Régions', placeholder: 'Filtrer par région' },
    department: { key: 'departmentsUuids', label: 'Départements', placeholder: 'Filtrer par département' },
    epci: { key: 'epcisUuids', label: 'EPCI', placeholder: 'Filtrer par EPCI' },
} as const satisfies Record<ParentType, { key: keyof DataFilter; label: string; placeholder: string }>;

// Which ancestor levels each tab can be filtered by.
const PARENT_TYPES: Record<CollectivityType, ParentType[]> = {
    region: [],
    department: ['region'],
    epci: ['region', 'department'],
    commune: ['region', 'department', 'epci'],
};

// Row shortcut: jump to the child tab, pre-filtered on the clicked row.
const DRILL_DOWNS: Record<
    CollectivityType,
    { target: CollectivityType; parent: ParentType; icon: string; tooltip: string }[]
> = {
    region: [
        {
            target: 'department',
            parent: 'region',
            icon: 'fr-icon-road-map-line',
            tooltip: 'Voir les départements de cette région',
        },
    ],
    department: [
        {
            target: 'epci',
            parent: 'department',
            icon: 'fr-icon-community-line',
            tooltip: 'Voir les EPCI de ce département',
        },
        {
            target: 'commune',
            parent: 'department',
            icon: 'fr-icon-home-4-line',
            tooltip: 'Voir les communes de ce département',
        },
    ],
    epci: [
        {
            target: 'commune',
            parent: 'epci',
            icon: 'fr-icon-home-4-line',
            tooltip: 'Voir les communes de cet EPCI',
        },
    ],
    commune: [],
};

const TYPE_LABELS: Record<CollectivityType, { tab: string; search: string; caption: string }> = {
    region: { tab: 'Régions', search: 'Rechercher une région', caption: 'Régions' },
    department: { tab: 'Départements', search: 'Rechercher un département', caption: 'Départements' },
    epci: { tab: 'EPCI', search: 'Rechercher un EPCI', caption: 'EPCI' },
    commune: { tab: 'Communes', search: 'Rechercher une commune', caption: 'Communes' },
};

interface DataFilter {
    q: string;
    // the collectivity type IS the tab — same `tab` param as the other admin lists
    tab: string;
    regionsUuids: string[];
    departmentsUuids: string[];
    epcisUuids: string[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    tab: collectivityTypes[0],
    regionsUuids: [],
    departmentsUuids: [],
    epcisUuids: [],
};

const Component: React.FC = () => {
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);
    const { navigate } = useFilterNavigation();

    const collectivityTypeSelected = (
        collectivityTypes.includes(filter.tab as CollectivityType) ? filter.tab : collectivityTypes[0]
    ) as CollectivityType;

    const parentTypes = PARENT_TYPES[collectivityTypeSelected];

    // DataTable resets its pagination whenever `filter` changes identity — keep it stable.
    // Built for the selected tab only: the others are unmounted (AdminTabs keepMounted=false).
    const apiFilter = useMemo(() => {
        const params: Record<string, string | string[]> = { q: filter.q };
        parentTypes.forEach((parent) => {
            const { key } = PARENT_FILTER_CONFIG[parent];
            params[key] = filter[key];
        });
        return params;
    }, [filter, parentTypes]);

    // communes computed on request (a short list), EPCIs and departments stored by the « Superpositions » report
    const typeChangeType = TYPE_CHANGE_COLLECTIVITY_TYPES.find((type) => type === collectivityTypeSelected);
    const typeChangeRates = useTypeChangeRates(typeChangeType ?? 'commune', apiFilter, !!typeChangeType);

    const filterActive =
        filter.q !== '' || parentTypes.some((parent) => filter[PARENT_FILTER_CONFIG[parent].key].length);

    const drillDown = (target: CollectivityType, parent: ParentType, uuid: string) =>
        setFilter({
            ...DATA_FILTER_INITIAL_VALUE,
            tab: target,
            [PARENT_FILTER_CONFIG[parent].key]: [uuid],
        });

    // one tab per collectivity type: the same table on another endpoint
    const tabs: AdminTab[] = collectivityTypes.map((type) => {
        const drillDowns = DRILL_DOWNS[type];
        const typeChangeShown = TYPE_CHANGE_COLLECTIVITY_TYPES.includes(type as TypeChangeCollectivityType);

        return {
            value: type,
            label: TYPE_LABELS[type].tab,
            content: (
                <DataTable<GeoCollectivity, typeof apiFilter>
                    endpoint={COLLECTIVITY_TYPES_ENDPOINTS_MAP[type]}
                    showCopyUuidCol
                    filter={apiFilter}
                    caption={TYPE_LABELS[type].caption}
                    filters={
                        <AdminFilters active={filterActive}>
                            <Input
                                label={TYPE_LABELS[type].search}
                                hint="Plusieurs : séparer par des virgules"
                                type="search"
                                placeholder="Nom ou code"
                                value={filter.q}
                                onChange={(event) => {
                                    const value = event.currentTarget.value;
                                    setFilter((filter) => ({
                                        ...filter,
                                        q: value,
                                    }));
                                }}
                            />

                            {PARENT_TYPES[type].map((parent) => {
                                const { key, label, placeholder } = PARENT_FILTER_CONFIG[parent];

                                return (
                                    <GeoParentFilter
                                        key={parent}
                                        collectivityType={parent}
                                        label={label}
                                        placeholder={placeholder}
                                        value={filter[key]}
                                        onChange={(uuids) => setFilter((filter) => ({ ...filter, [key]: uuids }))}
                                    />
                                );
                            })}
                        </AdminFilters>
                    }
                    tableHeader={[
                        <th scope="col" key="code">
                            Code
                        </th>,
                        <th scope="col" key="name">
                            Nom
                        </th>,
                        ...(drillDowns.length
                            ? [
                                  <th
                                      scope="col"
                                      key="drill-downs"
                                      style={{ width: `${3 * drillDowns.length + 2}rem` }}
                                  >
                                      Voir
                                  </th>,
                              ]
                            : []),
                        ...(typeChangeShown
                            ? [
                                  <th scope="col" key="type-change" style={{ width: '18rem' }}>
                                      <TypeChangeRateHeader collectivityType={type as TypeChangeCollectivityType} />
                                  </th>,
                              ]
                            : []),
                    ]}
                    tableBodyRenderFns={[
                        (item: GeoCollectivity) => item.code,
                        (item: GeoCollectivity) => item.name,
                        ...(drillDowns.length
                            ? [
                                  (item: GeoCollectivity) => (
                                      <span className={classes['drill-downs']}>
                                          {drillDowns.map(({ target, parent, icon, tooltip }) => (
                                              <Tooltip key={target} label={tooltip}>
                                                  <button
                                                      type="button"
                                                      className={`fr-btn fr-btn--tertiary-no-outline fr-btn--sm ${icon}`}
                                                      onClick={(event) => {
                                                          // the cell itself opens the edit form
                                                          event.stopPropagation();
                                                          drillDown(target, parent, item.uuid);
                                                      }}
                                                  >
                                                      {tooltip}
                                                  </button>
                                              </Tooltip>
                                          ))}
                                      </span>
                                  ),
                              ]
                            : []),
                        ...(typeChangeShown
                            ? [
                                  (item: GeoCollectivity) => (
                                      <TypeChangeRateCell uuid={item.uuid} typeChangeRates={typeChangeRates} />
                                  ),
                              ]
                            : []),
                    ]}
                    tableFooter={
                        typeChangeShown ? (
                            <TypeChangeRateFooter
                                typeChangeRates={typeChangeRates}
                                labelColSpan={drillDowns.length ? 3 : 2}
                            />
                        ) : undefined
                    }
                    onItemClick={({ uuid }) => navigate(`/admin/collectivites/${type}/form/${uuid}`)}
                />
            ),
        };
    });

    return (
        <LayoutAdminBase title="Liste des collectivités">
            <AdminTabs
                label="Niveaux de collectivité"
                tabs={tabs}
                value={collectivityTypeSelected}
                onChange={(tab) => setFilter((filter) => ({ ...filter, tab }))}
            />
        </LayoutAdminBase>
    );
};

export default Component;
