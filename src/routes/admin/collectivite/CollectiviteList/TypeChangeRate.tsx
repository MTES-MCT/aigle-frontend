import React from 'react';

import { formatOverlapRate, formatRate } from '@/components/admin/DetectionTypeOverlapReport/utils';
import { CollectivityTypeChange, CommuneTypeChange } from '@/models/detection-type-overlap-report';
import {
    TypeChangeCollectivityType,
    TypeChangeRates,
} from '@/routes/admin/collectivite/CollectiviteList/useTypeChangeRates';
import { DEFAULT_DATE_FORMAT } from '@/utils/constants';
import { Group, Loader, Table, Text, Tooltip } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';
import { format } from 'date-fns';

const DEFINITION =
    "Détections qui ont un type changeant d'un millésime à l'autre en zone à enjeux : parmi les détections " +
    'de type prescriptible du dernier millésime de la commune situées dans au moins une zone à enjeux, part de ' +
    "celles qui recouvrent une détection d'un autre type sur un millésime plus ancien (au moins 50 % de la " +
    'surface de la plus petite des deux). Le lien entre millésimes se faisant à type égal, la prescription de ces ' +
    'objets est faussée.';

const STORED_DEFINITION =
    ' Pour un EPCI ou un département : la somme de ses communes, calculée par le rapport « Superpositions » ' +
    'après chaque déploiement de données.';

const PLURAL_NAMES: Record<TypeChangeCollectivityType, string> = {
    commune: 'communes',
    epci: 'EPCI',
    department: 'départements',
};

export const TypeChangeRateHeader: React.FC<{ collectivityType: TypeChangeCollectivityType }> = ({
    collectivityType,
}) => (
    <Group gap={4} wrap="nowrap">
        Fausses superpositions des objets prescrits
        <Tooltip
            label={collectivityType === 'commune' ? DEFINITION : `${DEFINITION}${STORED_DEFINITION}`}
            multiline
            w={360}
            withArrow
        >
            <IconInfoCircle size={16} style={{ flexShrink: 0 }} />
        </Tooltip>
    </Group>
);

const isStored = (row: CommuneTypeChange | CollectivityTypeChange): row is CollectivityTypeChange =>
    'computedCommunesCount' in row;

const formatYears = ({ firstYear, lastYear }: CollectivityTypeChange) =>
    firstYear === lastYear ? `millésime ${lastYear}` : `millésimes ${firstYear}–${lastYear}`;

const Dimmed: React.FC<{ text: string }> = ({ text }) => (
    <Text size="sm" c="dimmed">
        {text}
    </Text>
);

export const TypeChangeRateCell: React.FC<{ uuid: string; typeChangeRates: TypeChangeRates }> = ({
    uuid,
    typeChangeRates: { ratesByUuid, loading },
}) => {
    if (loading) {
        return <Loader size="xs" />;
    }

    const row = ratesByUuid[uuid];
    if (row && isStored(row) && !row.computedCommunesCount) {
        return <Dimmed text="Pas encore calculé" />;
    }
    if (!row?.detectionsCount) {
        return <Dimmed text="—" />;
    }

    return (
        <>
            <Text size="sm" fw={600}>
                {formatOverlapRate(row.typeChangingCount, row.detectionsCount)}
            </Text>
            <Text size="xs" c="dimmed">
                {row.typeChangingCount} / {row.detectionsCount} détections,{' '}
                {isStored(row) ? formatYears(row) : `millésime ${row.year}`}
            </Text>
            {isStored(row) ? (
                <Text size="xs" c="dimmed">
                    {row.computedCommunesCount < row.communesCount
                        ? `${row.computedCommunesCount} communes calculées sur ${row.communesCount}, `
                        : ''}
                    {row.computedAt // a timestamp: the local day, not the UTC one
                        ? `calculé le ${format(new Date(row.computedAt), DEFAULT_DATE_FORMAT)}`
                        : ''}
                </Text>
            ) : null}
        </>
    );
};

// Footer of the tab (Code, Nom, the drill-downs if any, then this column): the mean of the rows' rates.
export const TypeChangeRateFooter: React.FC<{ typeChangeRates: TypeChangeRates; labelColSpan: number }> = ({
    typeChangeRates: { collectivityType, communeRates, collectivities, loading, error },
    labelColSpan,
}) => {
    if (error) {
        return <Table.Td colSpan={labelColSpan + 1}>Taux non calculé : {error.message}</Table.Td>;
    }

    const rows = communeRates?.communes ?? collectivities;
    if (loading || (!rows && !communeRates)) {
        return (
            <>
                <Table.Td colSpan={labelColSpan}>Moyenne</Table.Td>
                <Table.Td>
                    <Loader size="xs" />
                </Table.Td>
            </>
        );
    }

    if (!rows && communeRates) {
        return (
            <Table.Td colSpan={labelColSpan + 1}>
                <Text size="sm" c="dimmed">
                    Les fausses superpositions sont calculées pour {communeRates.maxCommunes} communes au plus : affinez
                    la recherche ({communeRates.communesCount} communes).
                </Text>
            </Table.Td>
        );
    }

    // a row without any prescribable detection in zone à enjeux has no rate
    const rated = (rows ?? []).filter((row) => row.detectionsCount);
    const average = rated.length
        ? rated.reduce((sum, row) => sum + row.typeChangingCount / row.detectionsCount, 0) / rated.length
        : null;
    const name = PLURAL_NAMES[collectivityType];

    return (
        <>
            <Table.Td colSpan={labelColSpan}>
                Moyenne des {rated.length} {name} ayant des détections (sur {rows?.length ?? 0})
            </Table.Td>
            <Table.Td>
                <Text size="sm" fw={600}>
                    {average === null ? '—' : formatRate(average)}
                </Text>
            </Table.Td>
        </>
    );
};
