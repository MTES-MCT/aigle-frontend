import React from 'react';

import { formatOverlapRate, formatRate } from '@/components/admin/DetectionTypeOverlapReport/utils';
import { TypeChangeRates } from '@/routes/admin/collectivite/CollectiviteList/useTypeChangeRates';
import { Group, Loader, Table, Text, Tooltip } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';

const DEFINITION =
    "Détections qui ont un type changeant d'un millésime à l'autre en zone à enjeux : parmi les détections " +
    'de type prescriptible du dernier millésime de la commune en zone à enjeux, part de celles qui recouvrent ' +
    "une détection d'un autre type sur un millésime plus ancien (au moins 50 % de la surface de la plus petite " +
    'des deux). Le lien entre millésimes se faisant à type égal, la prescription de ces objets est faussée.';

export const TypeChangeRateHeader: React.FC = () => (
    <Group gap={4} wrap="nowrap">
        Fausses superpositions des objets prescrits
        <Tooltip label={DEFINITION} multiline w={360} withArrow>
            <IconInfoCircle size={16} style={{ flexShrink: 0 }} />
        </Tooltip>
    </Group>
);

export const TypeChangeRateCell: React.FC<{ uuid: string; typeChangeRates: TypeChangeRates }> = ({
    uuid,
    typeChangeRates: { ratesByUuid, loading },
}) => {
    if (loading) {
        return <Loader size="xs" />;
    }

    const commune = ratesByUuid[uuid];
    if (!commune?.detectionsCount) {
        return (
            <Text size="sm" c="dimmed">
                —
            </Text>
        );
    }

    return (
        <>
            <Text size="sm" fw={600}>
                {formatOverlapRate(commune.typeChangingCount, commune.detectionsCount)}
            </Text>
            <Text size="xs" c="dimmed">
                {commune.typeChangingCount} / {commune.detectionsCount} détections, millésime {commune.year}
            </Text>
        </>
    );
};

// Footer of the communes tab (Code, Nom, then this column): the mean of the communes' rates.
export const TypeChangeRateFooter: React.FC<{ typeChangeRates: TypeChangeRates }> = ({
    typeChangeRates: { rates, loading, error },
}) => {
    if (error) {
        return <Table.Td colSpan={3}>Taux non calculé : {error.message}</Table.Td>;
    }

    if (loading || !rates) {
        return (
            <>
                <Table.Td colSpan={2}>Moyenne</Table.Td>
                <Table.Td>
                    <Loader size="xs" />
                </Table.Td>
            </>
        );
    }

    if (!rates.communes) {
        return (
            <Table.Td colSpan={3}>
                <Text size="sm" c="dimmed">
                    Les fausses superpositions sont calculées pour {rates.maxCommunes} communes au plus : affinez la
                    recherche ({rates.communesCount} communes).
                </Text>
            </Table.Td>
        );
    }

    // a commune without any prescribable detection in zone à enjeux has no rate
    const communesRated = rates.communes.filter((commune) => commune.detectionsCount);
    const average = communesRated.length
        ? communesRated.reduce((sum, commune) => sum + commune.typeChangingCount / commune.detectionsCount, 0) /
          communesRated.length
        : null;

    return (
        <>
            <Table.Td colSpan={2}>
                Moyenne des {communesRated.length} communes ayant des détections (sur {rates.communes.length})
            </Table.Td>
            <Table.Td>
                <Text size="sm" fw={600}>
                    {average === null ? '—' : formatRate(average)}
                </Text>
            </Table.Td>
        </>
    );
};
