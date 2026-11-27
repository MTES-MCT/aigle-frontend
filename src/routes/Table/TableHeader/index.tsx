import React from 'react';

import { parcelEndpoints } from '@/api/endpoints';
import { objectsFilterToApiParams } from '@/components/Map/utils/api';
import Tooltip from '@/components/dsfr/Tooltip';
import Loader from '@/components/ui/Loader';
import { ObjectsFilter } from '@/models/detection-filter';
import { ParcelOverview } from '@/models/parcel';
import { FormValues } from '@/routes/Table/utils';
import { useObjectsFilter } from '@/store/slices/objects-filter';
import { useStatistics } from '@/store/slices/statistics';
import api from '@/utils/api';
import { formatBigInt } from '@/utils/format';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';

const calculatePercentage = (count: number, total: number): string =>
    `${total === 0 ? 0 : Math.round((count / total) * 100)}\u00a0%`;

interface ParcelOverviewItem {
    count: number;
    percentage: string;
    // singular and plural, as read after the count
    label: [string, string];
    name: string;
    tooltip: string;
}

interface ParcelOverviewWithPercentage {
    items: ParcelOverviewItem[];
    total: number;
}

// Collectivities travel as one object, never as positional lists: a misplaced
// argument would silently report another perimeter's figures.
const fetchData = async (
    signal: AbortSignal,
    objectsFilter: ObjectsFilter,
    collectivities: FormValues,
    otherObjectTypesUuids: Set<string>,
): Promise<ParcelOverviewWithPercentage> => {
    const data = await api<ParcelOverview>(parcelEndpoints.overview, {
        signal,
        params: {
            ...objectsFilterToApiParams(objectsFilter, otherObjectTypesUuids),
            communesUuids: collectivities.communesUuids.join(','),
            epcisUuids: collectivities.epcisUuids.join(','),
            departmentsUuids: collectivities.departmentsUuids.join(','),
            regionsUuids: collectivities.regionsUuids.join(','),
        },
    });

    // if there is not `notVerified` field, it means we are dealing with control statuses instead of detection statuses
    if (!data.notVerified) {
        return {
            items: [
                {
                    count: data.controlled,
                    percentage: calculatePercentage(data.controlled, data.total),
                    label: ['contrôlée', 'contrôlées'],
                    name: 'Contrôlées',
                    tooltip:
                        'Statut de contrôle modifié par un agent (contrôlé terrain, courrier préalable envoyé, PV dressé, astreinte administrative, rapport de constatations rédigé, remis en état).',
                },
                {
                    count: data.notControlled,
                    percentage: calculatePercentage(data.notControlled, data.total),
                    label: ['non contrôlée', 'non contrôlées'],
                    name: 'Non contrôlées',
                    tooltip: 'Statut de contrôle encore "Non contrôlé", sans action d\'un agent.',
                },
            ],
            total: data.total,
        };
    }

    return {
        items: [
            {
                count: data.verified,
                percentage: calculatePercentage(data.verified, data.total),
                label: ['vérifiée', 'vérifiées'],
                name: 'Vérifiées',
                tooltip: 'Statut de validation modifié par un agent (suspect, légal ou invalidé).',
            },
            {
                count: data.notVerified,
                percentage: calculatePercentage(data.notVerified, data.total),
                label: ['non vérifiée', 'non vérifiées'],
                name: 'Non vérifiées',
                tooltip: 'Statut de validation encore "Non vérifié", sans action d\'un agent.',
            },
        ],
        total: data.total,
    };
};

interface ComponentInnerProps extends FormValues {
    objectsFilter: ObjectsFilter;
    otherObjectTypesUuids: Set<string>;
}
const ComponentInner: React.FC<ComponentInnerProps> = ({
    objectsFilter,
    otherObjectTypesUuids,
    ...collectivities
}: ComponentInnerProps) => {
    // the plans narrow the list enough: no perimeter needed to follow them
    const queryEnabled =
        collectivities.communesUuids.length > 0 || collectivities.epcisUuids.length > 0 || !!objectsFilter.controlPlan;
    const { data, isFetching, error, refetch } = useQuery({
        queryKey: [
            parcelEndpoints.overview,
            Object.values(objectsFilter),
            collectivities.communesUuids.join(','),
            collectivities.epcisUuids.join(','),
            collectivities.departmentsUuids.join(','),
            collectivities.regionsUuids.join(','),
        ],
        placeholderData: keepPreviousData,
        queryFn: ({ signal }) => fetchData(signal, objectsFilter, collectivities, otherObjectTypesUuids),
        enabled: queryEnabled,
    });

    if (!queryEnabled) {
        return null;
    }

    if (!data) {
        return error ? (
            <div className="fr-alert fr-alert--error fr-alert--sm" role="alert">
                <p>Le décompte des parcelles n&apos;a pas pu être chargé.</p>
                <button
                    type="button"
                    className="fr-btn fr-btn--sm fr-btn--secondary fr-mt-1w"
                    onClick={() => refetch()}
                >
                    Réessayer
                </button>
            </div>
        ) : (
            <p className={classes.summary}>Décompte des parcelles…</p>
        );
    }

    return (
        // the share of the listed parcels an agent has dealt with, in one line
        <p className={clsx(classes.summary, isFetching && classes.busy)} aria-busy={isFetching || undefined}>
            {data.items.map(({ count, percentage, label, name }, index) => (
                <React.Fragment key={name}>
                    {index ? ' · ' : null}
                    <b>{formatBigInt(count)}</b> {count > 1 ? label[1] : label[0]} ({percentage})
                </React.Fragment>
            ))}
            <Tooltip
                label={
                    <>
                        {data.items.map(({ name, tooltip }) => (
                            <span key={name} className={classes.definition}>
                                <b>{name}</b> : {tooltip}
                            </span>
                        ))}
                    </>
                }
            >
                <button type="button" className="fr-btn--tooltip fr-btn">
                    Définitions
                </button>
            </Tooltip>
        </p>
    );
};

type ComponentProps = FormValues;

const Component: React.FC<ComponentProps> = (collectivities: ComponentProps) => {
    const { otherObjectTypesUuids } = useStatistics();
    const { objectsFilter } = useObjectsFilter();

    if (!objectsFilter || !otherObjectTypesUuids) {
        return <Loader />;
    }

    return (
        <ComponentInner
            objectsFilter={objectsFilter}
            {...collectivities}
            otherObjectTypesUuids={otherObjectTypesUuids}
        />
    );
};

export default Component;
