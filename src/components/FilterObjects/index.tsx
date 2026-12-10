import React, { useEffect, useId, useMemo, useRef } from 'react';

import Accordion from '@/components/dsfr/Accordion';
import Checkbox from '@/components/dsfr/Checkbox';
import Range from '@/components/dsfr/Range';
import ControlPlanFilter from '@/components/FilterObjects/ControlPlanFilter';
import { getZoneLayerTrackingName } from '@/components/Map/utils/tracking';
import { useExpandedSections } from '@/hooks/useExpandedSections';
import {
    detectionControlStatuses,
    DetectionValidationStatus,
    detectionValidationStatusesSelectable,
} from '@/models/detection';
import { DetectionEvolution, detectionEvolutions, ObjectsFilter } from '@/models/detection-filter';
import { MapGeoCustomZoneLayer } from '@/models/map-layer';
import { ObjectType, ObjectTypeMinimal } from '@/models/object-type';
import { useAuth } from '@/store/slices/auth';
import { useMap } from '@/store/slices/map';
import { getCustomZoneOpacities, getObjectTypeSquareColor, withAlpha } from '@/utils/colors';
import {
    DETECTION_CONTROL_STATUSES_NAMES_MAP,
    DETECTION_VALIDATION_STATUSES_NAMES_MAP,
    OTHER_OBJECT_TYPE,
} from '@/utils/constants';
import { trackEvent } from '@/utils/matomo';
import { DEFAULT_DETECTION_EVOLUTIONS } from '@/utils/objects-filter';
import {
    CUSTOM_PRESET_ID,
    CUSTOM_PRESET_LABEL,
    getMatchingPresetId,
    OBJECTS_FILTER_PRESETS,
} from '@/utils/objects-filter-presets';
import { notifications } from '@mantine/notifications';
import clsx from 'clsx';
import classes from './index.module.scss';

type Section = 'EVOLUTION' | 'OBJECT_TYPES' | 'PRESCRIPTION' | 'VALIDATION' | 'CONTROL' | 'CUSTOM_ZONES' | 'SCORE';

const ALL_SECTIONS: readonly Section[] = [
    'OBJECT_TYPES',
    'PRESCRIPTION',
    'VALIDATION',
    'CONTROL',
    'CUSTOM_ZONES',
    'EVOLUTION',
    'SCORE',
] as const;

const formatScore = (score: number) => String(Math.round(score));

const EVOLUTION_LABELS: Record<DetectionEvolution, string> = {
    KNOWN: 'Objets anciens',
    NEW: 'Objets nouveaux',
    DISAPPEARED: 'Objets disparus',
};

// the two latest years of the map's background imagery, as the year selector lists them
const getEvolutionHint = (evolution: DetectionEvolution, backgroundLayerYears: string[] = []) => {
    const [latestYear, previousYear] = backgroundLayerYears;

    if (!latestYear || !previousYear) {
        return {
            KNOWN: 'Détectés sur le dernier millésime et déjà avant',
            NEW: 'Détectés pour la première fois sur le dernier millésime',
            DISAPPEARED: 'Détectés sur le millésime précédent, n’apparaissent plus sur le dernier',
        }[evolution];
    }

    return {
        KNOWN: `Détectés en ${previousYear} et en ${latestYear}`,
        NEW: `Détectés pour la première fois en ${latestYear}`,
        DISAPPEARED: `Détectés en ${previousYear}, n’apparaissent plus en ${latestYear}`,
    }[evolution];
};

const getScorePercent = (score: number) => Math.round(score * 100);

// Each keyboard step and each move of the slider is a change: only the value the agent settles on is sent.
const SCORE_TRACKING_DELAY_MS = 1000;

const getPrescriptedTrackingName = (prescripted: ObjectsFilter['prescripted']) => {
    if (prescripted === null) {
        return 'ALL';
    }

    return prescripted ? 'PRESCRIBED' : 'NOT_PRESCRIBED';
};

interface ZoneSwatch {
    color: string;
    opacity: number;
}

/**
 * The square sits at the right end of the row and is drawn as on the map and in the legend: an
 * outline for an object type, a dashed tinted square for a zone. The name is truncated rather
 * than wrapped (wrapping pushes the square out of line with the checkbox), and it has to be its
 * own element because the DSFR checkbox label is a flex row, which drops the whitespace around a
 * bare text node.
 */
const LabelWithColor: React.FC<{ name: string; color?: string; zone?: ZoneSwatch; hatched?: boolean }> = ({
    name,
    color,
    zone,
    hatched,
}) => {
    const zoneOpacities = zone ? getCustomZoneOpacities(zone.opacity) : undefined;

    return (
        <span className={classes.label} title={name}>
            <span className={classes['label-name']}>{name}</span>
            {/* a disappeared object, as the map draws it in the color of its type */}
            {hatched ? (
                <span className={clsx(classes['color-square'], classes['color-square-hatched'])} aria-hidden="true" />
            ) : null}
            {color ? (
                <span
                    className={classes['color-square']}
                    style={{ borderColor: getObjectTypeSquareColor(color) }}
                    aria-hidden="true"
                />
            ) : null}
            {zone && zoneOpacities ? (
                <span
                    className={clsx(classes['color-square'], classes['color-square-zone'])}
                    style={{
                        borderColor: withAlpha(zone.color, zoneOpacities.line),
                        backgroundColor: withAlpha(zone.color, zoneOpacities.fill),
                    }}
                    aria-hidden="true"
                />
            ) : null}
        </span>
    );
};

interface ComponentProps {
    objectTypes: ObjectType[];
    objectsFilter: ObjectsFilter;
    mapGeoCustomZoneLayers: MapGeoCustomZoneLayer[];
    otherObjectTypesUuids: Set<string>;
    updateObjectsFilter: (objectsFilter: ObjectsFilter) => void;
    // Matomo category of the filter events: none are sent without it.
    trackingCategory?: string;
    // Called on every change the agent makes, never on a restored or programmatic one.
    onUserChange?: () => void;
    // « Mon plan de contrôle » on top: the map's panel only (the table lists every parcel)
    controlPlanShown?: boolean;
    // new / disappeared objects: the map's panel only (the table lists the latest millésime)
    evolutionsShown?: boolean;
}

const Component: React.FC<ComponentProps> = ({
    objectTypes,
    otherObjectTypesUuids,
    objectsFilter,
    mapGeoCustomZoneLayers,
    updateObjectsFilter,
    trackingCategory,
    onUserChange,
    controlPlanShown = false,
    evolutionsShown = false,
}: ComponentProps) => {
    const { isExpanded, toggleSection } = useExpandedSections(ALL_SECTIONS);
    const { settings, backgroundLayerYears } = useMap();
    const { canAccessControlPlan } = useAuth();
    const scoreTrackingRef = useRef<{ timer: ReturnType<typeof setTimeout>; from: number; send: () => void } | null>(
        null,
    );

    const update = (patch: Partial<ObjectsFilter>) => updateObjectsFilter({ ...objectsFilter, ...patch });

    const objectTypesToDisplay: ObjectTypeMinimal[] = useMemo(() => {
        if (otherObjectTypesUuids.size === 0) {
            return objectTypes;
        }

        return [...objectTypes.filter((ot) => !otherObjectTypesUuids.has(ot.uuid)), OTHER_OBJECT_TYPE];
    }, [objectTypes, otherObjectTypesUuids]);

    const selectedPresetId = useMemo(() => getMatchingPresetId(objectsFilter) ?? CUSTOM_PRESET_ID, [objectsFilter]);

    // leaving the page unmounts the filters: the pending score event is sent rather than lost
    useEffect(
        () => () => {
            const pending = scoreTrackingRef.current;

            if (pending) {
                clearTimeout(pending.timer);
                pending.send();
            }
        },
        [],
    );

    const trackFilterEvent = (action: string, name: string) => {
        if (trackingCategory) {
            trackEvent(trackingCategory, action, name);
        }
    };

    const getObjectTypeTrackingName = (uuid: string) =>
        [...objectTypes, OTHER_OBJECT_TYPE].find((objectType) => objectType.uuid === uuid)?.name ?? 'Inconnu';

    // One event per value ticked or unticked: 'Validation : +SUSPECT', 'Contrôle : -CONTROLLED_FIELD'.
    const trackListChanges = (
        dimension: string,
        previous: string[],
        next: string[],
        getLabel: (value: string) => string = (value) => value,
    ) => {
        next.filter((value) => !previous.includes(value)).forEach((value) =>
            trackFilterEvent('Filtre modifié', `${dimension} : +${getLabel(value)}`),
        );
        previous
            .filter((value) => !next.includes(value))
            .forEach((value) => trackFilterEvent('Filtre modifié', `${dimension} : -${getLabel(value)}`));
    };

    // The agent's own changes only: presets, url restores and 'Rendre visible' update the store directly.
    const updateFromUser = (patch: Partial<ObjectsFilter>) => {
        onUserChange?.();
        update(patch);
    };

    const applyPreset = (presetId: string) => {
        const preset = OBJECTS_FILTER_PRESETS.find(({ id }) => id === presetId);

        if (preset) {
            trackFilterEvent('Filtre rapide appliqué', preset.id);
            updateFromUser(preset.filter);
        }
    };

    const changeScore = (score: number) => {
        const previousScore = objectsFilter.score;
        if (score === previousScore) {
            return;
        }

        updateFromUser({ score });

        if (!trackingCategory) {
            return;
        }

        const pending = scoreTrackingRef.current;
        const from = pending ? pending.from : previousScore;
        if (pending) {
            clearTimeout(pending.timer);
        }

        const send = () => {
            scoreTrackingRef.current = null;
            if (getScorePercent(score) !== getScorePercent(from)) {
                trackEvent(trackingCategory, 'Score modifié', String(getScorePercent(score)));
            }
        };

        scoreTrackingRef.current = { from, send, timer: setTimeout(send, SCORE_TRACKING_DELAY_MS) };
    };

    const toggleInArray = <T,>(values: T[], value: T, checked: boolean): T[] =>
        checked ? [...values, value] : values.filter((item) => item !== value);

    /**
     * ILLEGAL has no checkbox any more but several presets still set it, so a toggle must not
     * silently drop it. The exception is unticking the last visible status: leaving ILLEGAL
     * behind would show an unfiltered-looking panel that is still filtering.
     */
    const toggleValidationStatus = (status: DetectionValidationStatus, checked: boolean) => {
        const next = toggleInArray(objectsFilter.detectionValidationStatuses, status, checked);
        const anySelectableLeft = next.some((value) => detectionValidationStatusesSelectable.includes(value));
        const detectionValidationStatuses = anySelectableLeft ? next : [];

        trackListChanges('Validation', objectsFilter.detectionValidationStatuses, detectionValidationStatuses);
        updateFromUser({ detectionValidationStatuses });
    };

    // Two checkboxes stand in for a tri-state: both ticked means no filter. Unticking one
    // always leaves the other ticked, so a click never lands on "nothing selected" (which
    // would show nothing) nor bounces the box the user just clicked back on.
    const setPrescripted = (target: boolean, checked: boolean) => {
        const prescripted = checked ? null : !target;

        if (prescripted !== objectsFilter.prescripted) {
            trackFilterEvent('Filtre modifié', `Prescription : =${getPrescriptedTrackingName(prescripted)}`);
        }
        updateFromUser({ prescripted });
    };

    const selectedEvolutions = objectsFilter.evolutions ?? DEFAULT_DETECTION_EVOLUTIONS;

    const toggleEvolution = (evolution: DetectionEvolution, checked: boolean) => {
        const evolutions = toggleInArray(selectedEvolutions, evolution, checked);

        if (!evolutions.length) {
            notifications.show({
                color: 'red',
                title: 'Évolution du territoire',
                message: 'Au moins un type d’objets doit rester sélectionné',
            });
            trackFilterEvent('Filtre refusé', 'Dernière évolution');
            return;
        }

        trackListChanges('Évolution', selectedEvolutions, evolutions);
        updateFromUser({ evolutions });
    };

    const isPrescriptedChecked = (target: boolean) =>
        objectsFilter.prescripted === null || objectsFilter.prescripted === target;

    const hintsId = `objects-filter-${useId()}`;

    return (
        <div className={classes.container}>
            {controlPlanShown && canAccessControlPlan() ? (
                <ControlPlanFilter
                    objectsFilter={objectsFilter}
                    onChange={(checked) => {
                        trackFilterEvent('Filtre modifié', `Plan de contrôle : ${checked ? '+' : '-'}`);
                        updateFromUser({ controlPlan: checked, controlPlanUuid: null });
                    }}
                />
            ) : null}
            <div className={clsx('fr-select-group', classes.preset)}>
                <label className="fr-label" htmlFor="objects-filter-preset">
                    Filtres rapides
                </label>
                <select
                    className="fr-select"
                    id="objects-filter-preset"
                    value={selectedPresetId}
                    onChange={(event) => applyPreset(event.currentTarget.value)}
                >
                    {OBJECTS_FILTER_PRESETS.map(({ id, label }) => (
                        <option key={id} value={id}>
                            {label}
                        </option>
                    ))}
                    <option value={CUSTOM_PRESET_ID} disabled>
                        {CUSTOM_PRESET_LABEL}
                    </option>
                </select>
            </div>

            <div className="fr-accordions-group">
                <Accordion
                    title="Catégories"
                    expanded={isExpanded('OBJECT_TYPES')}
                    onToggle={(expanded) => toggleSection('OBJECT_TYPES', expanded)}
                >
                    <fieldset className={classes.fieldset}>
                        <legend className="fr-sr-only">Catégories</legend>
                        <button
                            type="button"
                            className={clsx(
                                'fr-btn fr-btn--tertiary fr-icon-check-line fr-btn--icon-left',
                                classes['select-all'],
                            )}
                            onClick={() => {
                                trackFilterEvent(
                                    'Filtre modifié',
                                    `Type d’objet : ${objectsFilter.objectTypesUuids.length ? '-' : '+'}TOUS`,
                                );
                                updateFromUser({
                                    // the rows shown, « Autres » included: its uuid stands for the grouped types
                                    objectTypesUuids: objectsFilter.objectTypesUuids.length
                                        ? []
                                        : objectTypesToDisplay.map(({ uuid }) => uuid),
                                });
                            }}
                        >
                            {objectsFilter.objectTypesUuids.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                        </button>
                        {objectTypesToDisplay.map(({ uuid, name, color }) => (
                            <Checkbox
                                key={uuid}
                                className={classes.checkbox}
                                checked={objectsFilter.objectTypesUuids.includes(uuid)}
                                label={<LabelWithColor name={name} color={color} />}
                                onChange={(checked) => {
                                    const objectTypesUuids = toggleInArray(
                                        objectsFilter.objectTypesUuids,
                                        uuid,
                                        checked,
                                    );

                                    trackListChanges(
                                        'Type d’objet',
                                        objectsFilter.objectTypesUuids,
                                        objectTypesUuids,
                                        getObjectTypeTrackingName,
                                    );
                                    updateFromUser({ objectTypesUuids });
                                }}
                            />
                        ))}
                        {!objectsFilter.objectTypesUuids.length ? (
                            <p className={classes['empty-filter-text']}>
                                Aucun filtre sur les types n&apos;est appliqué
                            </p>
                        ) : null}
                    </fieldset>
                </Accordion>

                <Accordion
                    title="Prescription"
                    expanded={isExpanded('PRESCRIPTION')}
                    onToggle={(expanded) => toggleSection('PRESCRIPTION', expanded)}
                >
                    <fieldset className={classes.fieldset} aria-describedby={`${hintsId}-prescription`}>
                        <legend className="fr-sr-only">Prescription</legend>
                        <p id={`${hintsId}-prescription`} className={classes['section-hint']}>
                            Les prescriptions sont appliquées automatiquement aux constructions et piscines détectées il
                            y a plus de 6 ans.
                        </p>
                        <Checkbox
                            className={classes.checkbox}
                            label="Non prescrit"
                            checked={isPrescriptedChecked(false)}
                            onChange={(checked) => setPrescripted(false, checked)}
                        />
                        <Checkbox
                            className={classes.checkbox}
                            label="Prescrit"
                            checked={isPrescriptedChecked(true)}
                            onChange={(checked) => setPrescripted(true, checked)}
                        />
                    </fieldset>
                </Accordion>

                <Accordion
                    title="Etat de conformité"
                    expanded={isExpanded('VALIDATION')}
                    onToggle={(expanded) => toggleSection('VALIDATION', expanded)}
                >
                    <fieldset className={classes.fieldset}>
                        <legend className="fr-sr-only">Etat de conformité</legend>
                        {detectionValidationStatusesSelectable.map((status) => (
                            <Checkbox
                                key={status}
                                className={classes.checkbox}
                                label={DETECTION_VALIDATION_STATUSES_NAMES_MAP[status]}
                                checked={objectsFilter.detectionValidationStatuses.includes(status)}
                                onChange={(checked) => toggleValidationStatus(status, checked)}
                            />
                        ))}
                        {!objectsFilter.detectionValidationStatuses.length ? (
                            <p className={classes['empty-filter-text']}>
                                Aucun filtre sur les statuts de validation n&apos;est appliqué
                            </p>
                        ) : null}
                    </fieldset>
                </Accordion>

                <Accordion
                    title="Statut du contrôle"
                    expanded={isExpanded('CONTROL')}
                    onToggle={(expanded) => toggleSection('CONTROL', expanded)}
                >
                    <fieldset className={classes.fieldset}>
                        <legend className="fr-sr-only">Statut du contrôle</legend>
                        {detectionControlStatuses.map((status) => (
                            <Checkbox
                                key={status}
                                className={classes.checkbox}
                                label={DETECTION_CONTROL_STATUSES_NAMES_MAP[status]}
                                checked={objectsFilter.detectionControlStatuses.includes(status)}
                                onChange={(checked) => {
                                    const detectionControlStatuses = toggleInArray(
                                        objectsFilter.detectionControlStatuses,
                                        status,
                                        checked,
                                    );

                                    trackListChanges(
                                        'Contrôle',
                                        objectsFilter.detectionControlStatuses,
                                        detectionControlStatuses,
                                    );
                                    updateFromUser({ detectionControlStatuses });
                                }}
                            />
                        ))}
                        {!objectsFilter.detectionControlStatuses.length ? (
                            <p className={classes['empty-filter-text']}>
                                Aucun filtre sur les statuts de contrôle n&apos;est appliqué
                            </p>
                        ) : null}
                    </fieldset>
                </Accordion>

                <Accordion
                    title="Zones à enjeux"
                    expanded={isExpanded('CUSTOM_ZONES')}
                    onToggle={(expanded) => toggleSection('CUSTOM_ZONES', expanded)}
                >
                    <fieldset className={classes.fieldset}>
                        <legend className="fr-sr-only">Zones à enjeux</legend>
                        {mapGeoCustomZoneLayers.map(({ name, customZoneUuids, color, opacity }) => (
                            <Checkbox
                                key={customZoneUuids.join(',')}
                                className={classes.checkbox}
                                checked={customZoneUuids.some((uuid) => objectsFilter.customZonesUuids.includes(uuid))}
                                label={<LabelWithColor name={name} zone={{ color, opacity }} />}
                                onChange={(checked) => {
                                    const zoneTrackingName = getZoneLayerTrackingName(
                                        { name, customZoneUuids },
                                        settings,
                                    );

                                    if (checked) {
                                        trackFilterEvent('Filtre modifié', `Zone à enjeux : +${zoneTrackingName}`);
                                        updateFromUser({
                                            customZonesUuids: Array.from(
                                                new Set([...objectsFilter.customZonesUuids, ...customZoneUuids]),
                                            ),
                                        });
                                        return;
                                    }

                                    const next = objectsFilter.customZonesUuids.filter(
                                        (uuid) => !customZoneUuids.includes(uuid),
                                    );

                                    if (!next.length) {
                                        // Detections outside every custom zone (zones urbaines) must not be
                                        // shown, so an empty selection is not a valid state.
                                        notifications.show({
                                            color: 'red',
                                            title: 'Zone à enjeux',
                                            message: 'Au moins une zone à enjeux doit rester sélectionnée',
                                        });
                                        trackFilterEvent('Filtre refusé', 'Dernière zone à enjeux');
                                        return;
                                    }

                                    trackFilterEvent('Filtre modifié', `Zone à enjeux : -${zoneTrackingName}`);
                                    updateFromUser({ customZonesUuids: next });
                                }}
                            />
                        ))}
                    </fieldset>
                </Accordion>

                {evolutionsShown ? (
                    <Accordion
                        title="Évolution du territoire"
                        expanded={isExpanded('EVOLUTION')}
                        onToggle={(expanded) => toggleSection('EVOLUTION', expanded)}
                    >
                        <fieldset className={classes.fieldset} aria-describedby={`${hintsId}-evolution`}>
                            <legend className="fr-sr-only">Évolution du territoire</legend>
                            <p id={`${hintsId}-evolution`} className={classes['section-hint']}>
                                Compare les deux derniers millésimes analysés de chaque commune.
                            </p>
                            {detectionEvolutions.map((evolution) => (
                                <Checkbox
                                    key={evolution}
                                    className={classes.checkbox}
                                    label={
                                        <LabelWithColor
                                            name={EVOLUTION_LABELS[evolution]}
                                            hatched={evolution === 'DISAPPEARED'}
                                        />
                                    }
                                    hint={getEvolutionHint(evolution, backgroundLayerYears)}
                                    checked={selectedEvolutions.includes(evolution)}
                                    onChange={(checked) => toggleEvolution(evolution, checked)}
                                />
                            ))}
                        </fieldset>
                    </Accordion>
                ) : null}

                <Accordion
                    title="Score de fiabilité"
                    expanded={isExpanded('SCORE')}
                    onToggle={(expanded) => toggleSection('SCORE', expanded)}
                >
                    <p id={`${hintsId}-score`} className={clsx(classes['section-hint'], classes['score-hint'])}>
                        Plus le score est élevé plus les détections affichées seront fiables, mais moins exhaustives.
                    </p>
                    <Range
                        label="Score minimum"
                        labelHidden
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(objectsFilter.score * 100)}
                        formatValue={formatScore}
                        describedBy={`${hintsId}-score ${hintsId}-score-message`}
                        onChange={(value) => changeScore(value / 100)}
                    />
                    <p
                        id={`${hintsId}-score-message`}
                        className={clsx('fr-message fr-message--info', classes['score-message'])}
                    >
                        Avec un score à 30, le taux d’erreur de l’IA est d’environ 10%
                    </p>
                </Accordion>
            </div>
        </div>
    );
};

export default Component;
