import { detectionEndpoints } from '@/api/endpoints';
import Table from '@/components/dsfr/Table';
import Loader from '@/components/ui/Loader';
import { DetectionListItem } from '@/models/detection';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
import TagsCell from '@/routes/Table/TagsCell';
import { DataTableFilter } from '@/routes/Table/utils';
import api from '@/utils/api';
import {
    DETECTION_CONTROL_STATUSES_BADGE_CLASSES,
    DETECTION_CONTROL_STATUSES_NAMES_MAP,
    DETECTION_PRESCRIPTION_STATUSES_BADGE_CLASSES,
    DETECTION_PRESCRIPTION_STATUSES_NAMES_MAP,
    DETECTION_VALIDATION_STATUSES_BADGE_CLASSES,
    DETECTION_VALIDATION_STATUSES_NAMES_MAP,
} from '@/utils/constants';
import { getDetectionObjectLink } from '@/utils/link';
import { trackEvent } from '@/utils/matomo';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

const ENDPOINT = detectionEndpoints.getList();

interface ParcelDataTableFilter extends DataTableFilter {
    parcelsUuids: string[];
}

// Opens the map in a new tab: same-host links are invisible to Matomo's link tracking.
const trackOpenOnMap = (item: DetectionListItem) =>
    trackEvent(
        TRACKING_CATEGORIES.table,
        'Objet ouvert sur la carte',
        `${item.detectionValidationStatus} / ${item.detectionControlStatus}`,
    );

const Badge: React.FC<{ label: string; className: string }> = ({ label, className }) => (
    <p className={clsx('fr-badge fr-badge--sm fr-badge--no-icon', className)}>{label}</p>
);

interface ComponentProps {
    parcelUuid: string;
    parcelLabel: string;
    dataTableFilter: DataTableFilter;
    // the agent may edit several objects at once: each row gets a checkbox
    selectable: boolean;
    selectedUuids: string[];
    setSelectedUuids: React.Dispatch<React.SetStateAction<string[]>>;
}

const Component: React.FC<ComponentProps> = ({
    parcelUuid,
    parcelLabel,
    dataTableFilter,
    selectable,
    selectedUuids,
    setSelectedUuids,
}: ComponentProps) => {
    const checkboxIdPrefix = `detection-select-${useId()}`;
    const filter: ParcelDataTableFilter = { ...dataTableFilter, parcelsUuids: [parcelUuid] };

    // keyed under the `[ENDPOINT]` prefix that the bulk edit invalidates
    const { data, isFetching, error } = useQuery({
        queryKey: [ENDPOINT, ...Object.values(filter)],
        queryFn: ({ signal }) => api<DetectionListItem[]>(ENDPOINT, { params: { ...filter }, signal }),
        placeholderData: keepPreviousData,
        // statuses are edited on the map, in another tab
        refetchOnWindowFocus: true,
    });

    if (error) {
        return (
            <div className="fr-alert fr-alert--error fr-alert--sm" role="alert">
                <p>{error.message}</p>
            </div>
        );
    }

    if (!data) {
        return <Loader />;
    }

    const colsCount = 6 + (selectable ? 1 : 0);
    const uuids = data.map(({ uuid }) => uuid);
    const allSelected = uuids.length > 0 && uuids.every((uuid) => selectedUuids.includes(uuid));

    return (
        <Table
            caption={`Objets de la parcelle ${parcelLabel}`}
            size="sm"
            bordered
            busy={isFetching}
            className={classes.table}
        >
            <thead>
                <tr>
                    {selectable ? (
                        <th scope="col" className="fr-cell--fixed">
                            <div className="fr-checkbox-group fr-checkbox-group--sm">
                                <input
                                    type="checkbox"
                                    id={`${checkboxIdPrefix}-all`}
                                    checked={allSelected}
                                    disabled={!uuids.length}
                                    onChange={(event) => {
                                        const { checked } = event.currentTarget;
                                        setSelectedUuids((selected) => [
                                            ...selected.filter((uuid) => !uuids.includes(uuid)),
                                            ...(checked ? uuids : []),
                                        ]);
                                    }}
                                />
                                <label className="fr-label" htmlFor={`${checkboxIdPrefix}-all`}>
                                    {`Sélectionner tous les objets de la parcelle ${parcelLabel}`}
                                </label>
                            </div>
                        </th>
                    ) : null}
                    <th scope="col">Objet n°</th>
                    <th scope="col">Type</th>
                    <th scope="col">Millésime</th>
                    <th scope="col">Validation</th>
                    <th scope="col">Contrôle</th>
                    <th scope="col">Prescription</th>
                </tr>
            </thead>
            <tbody>
                {!data.length ? (
                    <tr>
                        <td colSpan={colsCount}>Aucun objet</td>
                    </tr>
                ) : null}
                {data.map((item) => {
                    const selected = selectedUuids.includes(item.uuid);
                    const checkboxId = `${checkboxIdPrefix}-${item.uuid}`;
                    const prescriptionStatus = item.detectionPrescriptionStatus || 'NOT_PRESCRIBED';

                    return (
                        <tr key={item.uuid} aria-selected={selectable ? selected : undefined}>
                            {selectable ? (
                                <td className="fr-cell--fixed">
                                    <div className="fr-checkbox-group fr-checkbox-group--sm">
                                        <input
                                            type="checkbox"
                                            id={checkboxId}
                                            checked={selected}
                                            onChange={(event) => {
                                                const { checked } = event.currentTarget;
                                                setSelectedUuids((uuids) =>
                                                    checked
                                                        ? [...uuids, item.uuid]
                                                        : uuids.filter((uuid) => uuid !== item.uuid),
                                                );
                                            }}
                                        />
                                        <label className="fr-label" htmlFor={checkboxId}>
                                            {`Sélectionner l’objet n°${item.detectionObjectId}`}
                                        </label>
                                    </div>
                                </td>
                            ) : null}
                            <td className={classes.nowrap}>
                                <Link
                                    className="fr-link fr-link--sm"
                                    target="_blank"
                                    title={`Ouvrir l’objet n°${item.detectionObjectId} sur la carte - nouvelle fenêtre`}
                                    to={getDetectionObjectLink(item.detectionObjectUuid)}
                                    onClick={() => trackOpenOnMap(item)}
                                    onAuxClick={(event: React.MouseEvent) => {
                                        // Middle click: browsers send it as auxclick only, never as click.
                                        if (event.button === 1) {
                                            trackOpenOnMap(item);
                                        }
                                    }}
                                >
                                    {item.detectionObjectId}
                                </Link>
                            </td>
                            <td>
                                <span className={classes['object-type']}>
                                    <ObjectTypeSquare color={item.objectType.color} />
                                    {item.objectType.name}
                                </span>
                            </td>
                            <td>
                                <TagsCell labels={item.tileSets.map((tileSet) => tileSet.name)} />
                            </td>
                            <td className={classes.nowrap}>
                                <Badge
                                    label={DETECTION_VALIDATION_STATUSES_NAMES_MAP[item.detectionValidationStatus]}
                                    className={
                                        DETECTION_VALIDATION_STATUSES_BADGE_CLASSES[item.detectionValidationStatus]
                                    }
                                />
                            </td>
                            <td className={classes.nowrap}>
                                <Badge
                                    label={DETECTION_CONTROL_STATUSES_NAMES_MAP[item.detectionControlStatus]}
                                    className={DETECTION_CONTROL_STATUSES_BADGE_CLASSES[item.detectionControlStatus]}
                                />
                            </td>
                            <td className={classes.nowrap}>
                                <Badge
                                    label={DETECTION_PRESCRIPTION_STATUSES_NAMES_MAP[prescriptionStatus]}
                                    className={DETECTION_PRESCRIPTION_STATUSES_BADGE_CLASSES[prescriptionStatus]}
                                />
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </Table>
    );
};

export default Component;
