import React, { useMemo, useState } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import Autocomplete, { AutocompleteOption } from '@/components/dsfr/Autocomplete';
import Checkbox from '@/components/dsfr/Checkbox';
import RadioGroup from '@/components/dsfr/RadioGroup';
import {
    ControlPlanCollectivityOption,
    ControlPlanCriteriaOptions,
    controlPlanParcelCriteria,
    controlPlanSorts,
} from '@/models/control-plan';
import {
    COLLECTIVITY_TYPE_LABELS,
    CRITERIA_FIELD_ATTRIBUTE,
    CriteriaFormErrors,
    CriteriaFormState,
    formatCollectivity,
    getTakenBy,
    MAX_PARCELS_COUNT,
    PARCEL_CRITERIA,
    toggleZoneGroup,
} from '@/routes/ControlPlan/criteria';
import InfoTooltip from '@/routes/ControlPlan/InfoTooltip';
import NoZoneAlert from '@/routes/ControlPlan/NoZoneAlert';
import {
    CONTROL_PLAN_QUERY_KEY,
    PRESCRIPTION_ESTIMATE_TEXT,
    SORT_HINTS,
    SORT_LABELS,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import ZoneSwatch from '@/routes/ControlPlan/ZoneSwatch';
import ObjectTypeSquare from '@/routes/Table/ObjectTypeSquare';
import api from '@/utils/api';
import { OTHER_OBJECT_TYPE } from '@/utils/constants';
import { useDebouncedValue } from '@mantine/hooks';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';

const SEARCH_DEBOUNCE_MS = 250;

interface CollectivityFieldProps {
    id: string;
    userGroupUuid: string;
    value: ControlPlanCollectivityOption | null;
    planUuid?: string;
    // a plan of the group runs on the picked one already
    taken: boolean;
    onChange: (collectivity: ControlPlanCollectivityOption | null) => void;
}

const describeOption = (option: ControlPlanCollectivityOption, planUuid?: string) =>
    [
        COLLECTIVITY_TYPE_LABELS[option.geoZoneType],
        option.activeControlPlan && option.activeControlPlan.uuid !== planUuid ? 'un plan y est en cours' : null,
    ]
        .filter(Boolean)
        .join(' · ');

// One commune or one EPCI of the group's territory, searched by name or code.
const CollectivityField: React.FC<CollectivityFieldProps> = ({
    id,
    userGroupUuid,
    value,
    planUuid,
    taken,
    onChange,
}: CollectivityFieldProps) => {
    const [query, setQuery] = useState(() => (value ? formatCollectivity(value) : ''));
    const [debouncedQuery] = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
    const searching = !!debouncedQuery && !value;
    const { data: collectivities, isFetching } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'collectivities', userGroupUuid, debouncedQuery],
        queryFn: ({ signal }) =>
            api<ControlPlanCollectivityOption[]>(controlPlanEndpoints.collectivities, {
                params: { userGroupUuid, q: debouncedQuery },
                signal,
            }),
        enabled: searching,
        placeholderData: keepPreviousData,
    });
    const options: AutocompleteOption[] = useMemo(
        () =>
            (collectivities ?? []).map((option) => ({
                value: option.uuid,
                label: formatCollectivity(option),
                description: describeOption(option, planUuid),
            })),
        [collectivities, planUuid],
    );

    return (
        <div {...{ [CRITERIA_FIELD_ATTRIBUTE]: 'collectivity' }} id={`${id}-collectivity`}>
            <Autocomplete
                label="Commune ou EPCI"
                hint="Un plan porte sur une seule collectivité de votre territoire. Recherchez-la par son nom ou son code."
                placeholder="Ex. : Bédarieux, 34028"
                value={query}
                options={options}
                loading={isFetching || query !== debouncedQuery}
                emptyText="Aucune commune ni aucun EPCI de votre territoire ne correspond."
                selected={!!value && !taken}
                unselectedError={
                    taken
                        ? 'Un plan est déjà en cours sur cette collectivité.'
                        : 'Choisissez une commune ou un EPCI dans la liste.'
                }
                onChange={(search) => {
                    setQuery(search);
                    if (value) {
                        onChange(null);
                    }
                }}
                onSelect={(option) => {
                    const picked = collectivities?.find(({ uuid }) => uuid === option.value) ?? null;
                    setQuery(option.label);
                    onChange(picked);
                    trackControlPlanEvent('Collectivité choisie', picked?.geoZoneType);
                }}
            />
        </div>
    );
};

interface TakenNoticeProps {
    collectivityName: string;
    planName: string;
    onOpen: () => void;
}

// One plan at a time on a collectivity: the agent is sent to the one running there.
const TakenNotice: React.FC<TakenNoticeProps> = ({ collectivityName, planName, onOpen }: TakenNoticeProps) => (
    <div className={clsx('fr-alert fr-alert--warning fr-alert--sm', classes.taken)} role="status">
        <h4 className="fr-alert__title">Un plan est déjà en cours sur {collectivityName}</h4>
        <p>
            Votre groupe ne mène qu’un plan à la fois par collectivité&nbsp;: reprenez «&nbsp;{planName}&nbsp;», ou
            choisissez une autre commune ou un autre EPCI.
        </p>
        <button
            type="button"
            className={clsx(
                'fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-right fr-icon-arrow-right-line',
                classes['taken-action'],
            )}
            onClick={onOpen}
        >
            Ouvrir ce plan
        </button>
    </div>
);

interface ComponentProps {
    // prefixes the ids of the field containers (`${id}-zoneGroups`…), which the error summary links to
    id: string;
    state: CriteriaFormState;
    onChange: (state: CriteriaFormState) => void;
    options: ControlPlanCriteriaOptions;
    errors: CriteriaFormErrors;
    userGroupUuid: string;
    // the plan being prepared, none for a new one
    planUuid?: string;
    // a validated plan keeps its collectivity
    collectivityLocked: boolean;
    onOpenPlan: (planUuid: string) => void;
}

const Component: React.FC<ComponentProps> = ({
    id,
    state,
    onChange,
    options,
    errors,
    userGroupUuid,
    planUuid,
    collectivityLocked,
    onOpenPlan,
}: ComponentProps) => {
    const update = (patch: Partial<CriteriaFormState>) => onChange({ ...state, ...patch });

    const objectTypesToDisplay = useMemo(() => {
        const types = options.objectTypes
            .filter(({ status }) => status !== 'OTHER_CATEGORY')
            .map(({ uuid, name, color }) => ({ uuid, name, color }));

        return options.objectTypes.some(({ status }) => status === 'OTHER_CATEGORY')
            ? [...types, OTHER_OBJECT_TYPE]
            : types;
    }, [options]);

    // what « Autres » stands for
    const otherTypeNames = useMemo(
        () =>
            options.objectTypes
                .filter(({ status }) => status === 'OTHER_CATEGORY')
                .map(({ name }) => name)
                .sort((a, b) => a.localeCompare(b, 'fr')),
        [options],
    );

    const toggle = <T,>(values: T[], value: T, checked: boolean): T[] =>
        checked ? [...values, value] : values.filter((item) => item !== value);

    const renderError = (field: keyof CriteriaFormState) =>
        errors[field] ? (
            <p className={clsx('fr-message fr-message--error', classes.error)} id={`${id}-${field}-error`}>
                {errors[field]}
            </p>
        ) : null;

    const fieldProps = (field: keyof CriteriaFormState) => ({
        id: `${id}-${field}`,
        [CRITERIA_FIELD_ATTRIBUTE]: field,
    });

    const takenBy = getTakenBy(state, planUuid);
    const collectivityFixed = collectivityLocked || options.singleCollectivity;

    return (
        <div className={classes.container}>
            <section className={classes.section} aria-labelledby={`${id}-where`}>
                <h3 id={`${id}-where`} className={classes.title}>
                    Dans quelle collectivité souhaitez-vous intervenir&nbsp;?
                </h3>
                {collectivityFixed && state.collectivity ? (
                    <div>
                        <p className={classes.legend}>{COLLECTIVITY_TYPE_LABELS[state.collectivity.geoZoneType]}</p>
                        <p className={classes.value}>
                            {formatCollectivity(state.collectivity)}
                            <span className="fr-hint-text">
                                {options.singleCollectivity
                                    ? 'La seule commune de votre groupe.'
                                    : 'Le plan est validé : sa collectivité ne change plus.'}
                            </span>
                        </p>
                    </div>
                ) : (
                    <CollectivityField
                        id={id}
                        userGroupUuid={userGroupUuid}
                        value={state.collectivity}
                        planUuid={planUuid}
                        taken={!!takenBy}
                        onChange={(collectivity) => update({ collectivity })}
                    />
                )}
                {takenBy && state.collectivity ? (
                    <TakenNotice
                        collectivityName={state.collectivity.name}
                        planName={takenBy.name}
                        onOpen={() => {
                            trackControlPlanEvent('Plan en cours ouvert depuis les critères');
                            onOpenPlan(takenBy.uuid);
                        }}
                    />
                ) : null}
            </section>

            <section className={classes.section} aria-labelledby={`${id}-which`}>
                <h3 id={`${id}-which`} className={classes.title}>
                    Quelles parcelles souhaitez-vous cibler&nbsp;?
                </h3>
                <fieldset
                    className={classes.fieldset}
                    aria-describedby={errors.zoneGroups ? `${id}-zoneGroups-error` : undefined}
                    {...fieldProps('zoneGroups')}
                >
                    <legend className={classes.legend}>
                        Zones à enjeux
                        <span className="fr-hint-text">
                            Seuls les objets situés dans les zones cochées sont retenus.
                        </span>
                    </legend>
                    {state.zoneGroups.length ? (
                        <div className={classes.grid}>
                            {state.zoneGroups.map((group) => (
                                <div key={group.key} className={classes['option-row']}>
                                    <Checkbox
                                        className={classes.checkbox}
                                        label={
                                            <span className={classes['zone-label']}>
                                                {group.name}
                                                <ZoneSwatch color={group.color} />
                                            </span>
                                        }
                                        checked={group.selected}
                                        onChange={(selected) =>
                                            update({
                                                zoneGroups: toggleZoneGroup(state.zoneGroups, group.key, selected),
                                            })
                                        }
                                    />
                                    {group.description ? (
                                        <InfoTooltip
                                            label={`Définition : ${group.name}`}
                                            trackingName="Description de zone à enjeux"
                                        >
                                            {group.description}
                                        </InfoTooltip>
                                    ) : null}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <NoZoneAlert />
                    )}
                    {renderError('zoneGroups')}
                </fieldset>

                <fieldset
                    className={classes.fieldset}
                    aria-describedby={errors.objectTypesUuids ? `${id}-objectTypesUuids-error` : undefined}
                    {...fieldProps('objectTypesUuids')}
                >
                    <legend className={classes.legend}>Types d’objets</legend>
                    <button
                        type="button"
                        className={clsx('fr-btn fr-btn--tertiary fr-btn--sm', classes['select-all'])}
                        onClick={() =>
                            update({
                                objectTypesUuids: state.objectTypesUuids.length
                                    ? []
                                    : objectTypesToDisplay.map(({ uuid }) => uuid),
                            })
                        }
                    >
                        {state.objectTypesUuids.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                    </button>
                    <div className={classes.grid}>
                        {objectTypesToDisplay.map(({ uuid, name, color }) => (
                            <div key={uuid} className={classes['option-row']}>
                                <Checkbox
                                    className={classes.checkbox}
                                    label={
                                        <span className={classes['type-label']}>
                                            {name}
                                            <ObjectTypeSquare color={color} />
                                        </span>
                                    }
                                    checked={state.objectTypesUuids.includes(uuid)}
                                    onChange={(checked) =>
                                        update({ objectTypesUuids: toggle(state.objectTypesUuids, uuid, checked) })
                                    }
                                />
                                {uuid === OTHER_OBJECT_TYPE.uuid && otherTypeNames.length ? (
                                    <InfoTooltip
                                        label={`Types regroupés sous « ${OTHER_OBJECT_TYPE.name} »`}
                                        trackingName="Autres types d’objets"
                                    >
                                        {`${OTHER_OBJECT_TYPE.name} regroupe : ${otherTypeNames.join(', ')}.`}
                                    </InfoTooltip>
                                ) : null}
                            </div>
                        ))}
                    </div>
                    {renderError('objectTypesUuids')}
                </fieldset>

                <div className={classes.others}>
                    <p className={classes.subtitle}>
                        Autres critères
                        <span className="fr-hint-text">
                            Par défaut, les parcelles avec une procédure en cours ou une autorisation d’urbanisme sont
                            écartées.
                        </span>
                    </p>
                    {(['officialReportParcels', 'authorizedParcels'] as const).map((field) => (
                        <RadioGroup
                            key={field}
                            inline
                            legend={PARCEL_CRITERIA[field].legend}
                            legendAside={
                                <InfoTooltip
                                    label={`Définition : ${PARCEL_CRITERIA[field].legend}`}
                                    trackingName={PARCEL_CRITERIA[field].legend}
                                >
                                    {PARCEL_CRITERIA[field].definition}
                                </InfoTooltip>
                            }
                            value={state[field]}
                            options={controlPlanParcelCriteria.map((value) => ({
                                value,
                                label: PARCEL_CRITERIA[field].labels[value],
                            }))}
                            onChange={(value) => update({ [field]: value })}
                        />
                    ))}
                </div>
            </section>

            <section className={classes.section} aria-labelledby={`${id}-order`}>
                <h3 id={`${id}-order`} className={classes.title}>
                    Dans quel ordre les traiter&nbsp;?
                </h3>
                <RadioGroup
                    legend="Classer les parcelles par"
                    hint="Le classement choisit aussi les parcelles retenues : les premières, jusqu’au nombre maximum."
                    value={state.sort}
                    options={controlPlanSorts.map((value) => ({
                        value,
                        label: SORT_LABELS[value],
                        hint: SORT_HINTS[value],
                        aside:
                            value === 'PRESCRIPTION_SOON' ? (
                                <InfoTooltip
                                    label={'Définition : Bientôt prescrites'}
                                    trackingName="Prescription estimée"
                                >
                                    {PRESCRIPTION_ESTIMATE_TEXT}
                                </InfoTooltip>
                            ) : undefined,
                    }))}
                    onChange={(sort) => {
                        trackControlPlanEvent('Tri choisi', sort);
                        update({ sort });
                    }}
                />

                <div
                    className={clsx(
                        'fr-input-group',
                        errors.parcelsCount && 'fr-input-group--error',
                        classes['number-field'],
                    )}
                    {...fieldProps('parcelsCount')}
                >
                    <label className="fr-label" htmlFor={`${id}-parcels-count`}>
                        Nombre maximum de parcelles
                        <span className="fr-hint-text">
                            Selon vos capacités de contrôle. Vous pourrez ajouter des parcelles plus tard, depuis la
                            carte.
                        </span>
                    </label>
                    <input
                        className={clsx('fr-input', errors.parcelsCount && 'fr-input--error')}
                        type="number"
                        id={`${id}-parcels-count`}
                        min={1}
                        max={MAX_PARCELS_COUNT}
                        step={1}
                        value={Number.isNaN(state.parcelsCount) ? '' : state.parcelsCount}
                        aria-describedby={errors.parcelsCount ? `${id}-parcelsCount-error` : undefined}
                        onChange={(event) => update({ parcelsCount: event.currentTarget.valueAsNumber })}
                    />
                    {renderError('parcelsCount')}
                </div>
            </section>
        </div>
    );
};

export default Component;
