import React from 'react';

import { formatOverlapRate, formatRate } from '@/components/admin/DetectionTypeOverlapReport/utils';
import Loader from '@/components/dsfr/Loader';
import Tooltip from '@/components/dsfr/Tooltip';
import { CollectivityTypeChange, CommuneTypeChange } from '@/models/detection-type-overlap-report';
import {
    TypeChangeCollectivityType,
    TypeChangeRates,
} from '@/routes/admin/collectivite/CollectiviteList/useTypeChangeRates';
import { DEFAULT_DATE_FORMAT } from '@/utils/constants';
import { format } from 'date-fns';
import classes from './TypeChangeRate.module.scss';

const DEFINITION =
    'Dans le dernier millésime de la commune, parmi les détections situées dans au moins une zone à enjeux, part ' +
    "de celles qui recouvrent une détection d'un autre type du même millésime (au moins 50 % de la surface de la " +
    "plus petite des deux), l'une des deux étant d'un type prescriptible. Même calcul que la colonne « En zone à " +
    "enjeux », ligne « … dont l'un est prescriptible », du rapport « Superpositions de types ».";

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
    <span className={classes.header}>
        Fausses superpositions des objets prescrits
        <Tooltip
            label={
                <span className={classes.definition}>
                    {collectivityType === 'commune' ? DEFINITION : `${DEFINITION}${STORED_DEFINITION}`}
                </span>
            }
        >
            <button type="button" className="fr-btn--tooltip fr-btn">
                Définition : fausses superpositions des objets prescrits
            </button>
        </Tooltip>
    </span>
);

const isStored = (row: CommuneTypeChange | CollectivityTypeChange): row is CollectivityTypeChange =>
    'computedCommunesCount' in row;

const formatYears = ({ firstYear, lastYear }: CollectivityTypeChange) =>
    firstYear === lastYear ? `millésime ${lastYear}` : `millésimes ${firstYear}–${lastYear}`;

const Dimmed: React.FC<{ text: string }> = ({ text }) => <p className={classes.dimmed}>{text}</p>;

export const TypeChangeRateCell: React.FC<{ uuid: string; typeChangeRates: TypeChangeRates }> = ({
    uuid,
    typeChangeRates: { ratesByUuid, loading },
}) => {
    if (loading) {
        return <Loader size="sm" label="Calcul en cours…" />;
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
            <p className={classes.rate}>{formatOverlapRate(row.typeChangingCount, row.detectionsCount)}</p>
            <p className={classes.detail}>
                {row.typeChangingCount} / {row.detectionsCount} détections,{' '}
                {isStored(row) ? formatYears(row) : `millésime ${row.year}`}
            </p>
            {isStored(row) ? (
                <p className={classes.detail}>
                    {row.computedCommunesCount < row.communesCount
                        ? `${row.computedCommunesCount} communes calculées sur ${row.communesCount}, `
                        : ''}
                    {row.computedAt // a timestamp: the local day, not the UTC one
                        ? `calculé le ${format(new Date(row.computedAt), DEFAULT_DATE_FORMAT)}`
                        : ''}
                </p>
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
        return <td colSpan={labelColSpan + 1}>Taux non calculé : {error.message}</td>;
    }

    const rows = communeRates?.communes ?? collectivities;
    if (loading || (!rows && !communeRates)) {
        return (
            <>
                <td colSpan={labelColSpan}>Moyenne</td>
                <td>
                    <Loader size="sm" label="Calcul en cours…" />
                </td>
            </>
        );
    }

    if (!rows && communeRates) {
        return (
            <td colSpan={labelColSpan + 1}>
                <p className={classes.dimmed}>
                    Les fausses superpositions sont calculées pour {communeRates.maxCommunes} communes au plus : affinez
                    la recherche ({communeRates.communesCount} communes).
                </p>
            </td>
        );
    }

    // a row without any detection in zone à enjeux has no rate
    const rated = (rows ?? []).filter((row) => row.detectionsCount);
    const average = rated.length
        ? rated.reduce((sum, row) => sum + row.typeChangingCount / row.detectionsCount, 0) / rated.length
        : null;
    const name = PLURAL_NAMES[collectivityType];

    return (
        <>
            <td colSpan={labelColSpan}>
                Moyenne des {rated.length} {name} ayant des détections (sur {rows?.length ?? 0})
            </td>
            <td>
                <p className={classes.rate}>{average === null ? '—' : formatRate(average)}</p>
            </td>
        </>
    );
};
