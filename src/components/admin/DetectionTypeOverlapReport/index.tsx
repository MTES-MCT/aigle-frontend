import React from 'react';

import DateCell from '@/components/admin/DateCell';
import Table from '@/components/dsfr/Table';
import { DetectionTypeOverlapReport } from '@/models/detection-type-overlap-report';
import { formatBigInt } from '@/utils/format';

import classes from './index.module.scss';
import { formatOverlapRate, formatReportTileSets } from './utils';

interface Scope {
    label: string;
    detectionsCount: number;
    overlappingCount: number;
    overlappingPrescribableCount: number;
    overlappingCountByObjectType: Record<string, number>;
}

const getScopes = (report: DetectionTypeOverlapReport): Scope[] => {
    const all: Scope = {
        label: 'Toutes',
        detectionsCount: report.detectionsCount,
        overlappingCount: report.overlappingCount,
        overlappingPrescribableCount: report.overlappingPrescribableCount,
        overlappingCountByObjectType: Object.fromEntries(
            report.objectTypes.map((item) => [item.objectType.uuid, item.overlappingCount]),
        ),
    };
    const customZones: Scope = {
        label: 'En zone à enjeux',
        detectionsCount: report.customZonesDetectionsCount,
        overlappingCount: report.customZonesOverlappingCount,
        overlappingPrescribableCount: report.customZonesOverlappingPrescribableCount,
        overlappingCountByObjectType: Object.fromEntries(
            report.objectTypes.map((item) => [item.objectType.uuid, item.customZonesOverlappingCount]),
        ),
    };
    // the API stores the overall and in-zone figures only
    const outside: Scope = {
        label: 'Hors zone à enjeux',
        detectionsCount: all.detectionsCount - customZones.detectionsCount,
        overlappingCount: all.overlappingCount - customZones.overlappingCount,
        overlappingPrescribableCount: all.overlappingPrescribableCount - customZones.overlappingPrescribableCount,
        overlappingCountByObjectType: Object.fromEntries(
            report.objectTypes.map((item) => [
                item.objectType.uuid,
                item.overlappingCount - item.customZonesOverlappingCount,
            ]),
        ),
    };
    return [all, customZones, outside];
};

const RateCell: React.FC<{ count: number; total: number }> = ({ count, total }) => (
    <td className={classes.number}>
        <span className={classes.rate}>{formatOverlapRate(count, total)}</span>
        <span className={classes.count}>{formatBigInt(count)}</span>
    </td>
);

interface ComponentProps {
    report: DetectionTypeOverlapReport;
}

const Component: React.FC<ComponentProps> = ({ report }) => {
    const scopes = getScopes(report);

    return (
        <div className={classes.container}>
            <p className="fr-text--sm fr-mb-0">
                Millésime {formatReportTileSets(report)}, calculé le <DateCell date={report.reportDate} />
            </p>
            <Table caption="Superpositions de types" size="sm" bordered className={classes.table}>
                <thead>
                    <tr>
                        <th scope="col">
                            <span className="fr-sr-only">Mesure</span>
                        </th>
                        {scopes.map((scope) => (
                            <th scope="col" key={scope.label} className={classes.number}>
                                {scope.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <th scope="row">Détections</th>
                        {scopes.map((scope) => (
                            <td key={scope.label} className={classes.number}>
                                {formatBigInt(scope.detectionsCount)}
                            </td>
                        ))}
                    </tr>
                    <tr>
                        <th scope="row">Superposées à un autre type</th>
                        {scopes.map((scope) => (
                            <RateCell key={scope.label} count={scope.overlappingCount} total={scope.detectionsCount} />
                        ))}
                    </tr>
                    <tr>
                        <th scope="row">… dont l&apos;un est prescriptible</th>
                        {scopes.map((scope) => (
                            <RateCell
                                key={scope.label}
                                count={scope.overlappingPrescribableCount}
                                total={scope.detectionsCount}
                            />
                        ))}
                    </tr>
                    {report.objectTypes.map(({ objectType }) => (
                        <tr key={objectType.uuid}>
                            <th scope="row">
                                … dont l&apos;un est{' '}
                                <span className={classes['object-type']}>
                                    <span
                                        className={classes.swatch}
                                        style={{ backgroundColor: objectType.color }}
                                        aria-hidden="true"
                                    />
                                    {objectType.name}
                                </span>
                            </th>
                            {scopes.map((scope) => (
                                <RateCell
                                    key={scope.label}
                                    count={scope.overlappingCountByObjectType[objectType.uuid] ?? 0}
                                    total={scope.detectionsCount}
                                />
                            ))}
                        </tr>
                    ))}
                </tbody>
            </Table>
            <p className={`fr-text--xs fr-mb-0 ${classes.note}`}>
                Une détection est superposée quand elle recouvre une détection d&apos;un autre type du même millésime
                sur au moins 50 % de la surface de la plus petite des deux. Taux = détections superposées / détections
                de la colonne. Les types prescriptibles sont ceux qui avaient une durée de prescription au moment du
                calcul.
            </p>
        </div>
    );
};

export default Component;
