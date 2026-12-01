import React, { useEffect, useMemo, useRef, useState } from 'react';

import { controlPlanEndpoints, controlPlanWaveEndpoints, geoEndpoints } from '@/api/endpoints';
import Stepper from '@/components/dsfr/Stepper';
import Loader from '@/components/ui/Loader';
import { useHideSupportWidgets } from '@/hooks/useHideSupportWidgets';
import {
    ControlPlan,
    ControlPlanCriteriaOptions,
    ControlPlanEligibleCount,
    ControlPlanSort,
    ControlPlanValidationReport,
    ControlPlanWave,
    ControlPlanWaveInput,
    DEFAULT_CONTROL_PLAN_SORT,
} from '@/models/control-plan';
import { GeoCollectivity } from '@/models/geo/_common';
import BinButton from '@/routes/ControlPlan/BinButton';
import ConfirmModal from '@/routes/ControlPlan/ConfirmModal';
import {
    ADVANCED_FIELDS,
    CRITERIA_FIELD_ATTRIBUTE,
    CRITERIA_FIELD_LABELS,
    CRITERIA_FIELDS_ORDER,
    CriteriaFormErrors,
    CriteriaFormState,
    criteriaFormStateToInput,
    DEFAULT_SCORE_MIN,
    getCriteriaSummary,
    getDefaultPerimeterLabels,
    getInitialCriteriaFormState,
    isAdvancedDefault,
    validateCriteriaFormState,
} from '@/routes/ControlPlan/criteria';
import CriteriaForm from '@/routes/ControlPlan/CriteriaForm';
import ErrorAlert from '@/routes/ControlPlan/ErrorAlert';
import PlanWorkspace from '@/routes/ControlPlan/PlanWorkspace';
import { hasNoZone, usePrerequisites } from '@/routes/ControlPlan/prerequisites-query';
import {
    CONTROL_PLAN_QUERY_KEY,
    formatCount,
    invalidateControlPlanQueries,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import api, { ApiError } from '@/utils/api';
import { formatBigInt } from '@/utils/format';
import { geoZoneToGeoOption } from '@/utils/geojson';
import { scrollBelowHeader } from '@/utils/html';
import { useDebouncedValue } from '@mantine/hooks';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import classes from './index.module.scss';

const STEP_TRACKING_NAMES = ['CRITERIA', 'PLAN'];

// The first wave is the plan itself; the next ones add parcels to it and are called by their number.
const getSteps = (firstWave: boolean) => ['Critères', firstWave ? 'Votre plan de contrôle' : 'Parcelles à ajouter'];

const FORM_ID = 'control-plan-criteria';

// the count waits for the agent to stop changing the criteria: each one costs a few seconds of computation
const ELIGIBLE_COUNT_DEBOUNCE_MS = 800;

type Step = 1 | 2;

// The names of a perimeter only known by its uuids (a wave reloaded): the selects and the summaries show them.
const fetchPerimeterLabels = async (communesUuids: string[], epcisUuids: string[]) => {
    const results = await Promise.allSettled([
        ...communesUuids.map((uuid) => api<GeoCollectivity>(geoEndpoints.commune.detail(uuid))),
        ...epcisUuids.map((uuid) => api<GeoCollectivity>(geoEndpoints.epci.detail(uuid))),
    ]);

    return results.reduce<Record<string, string>>((labels, result) => {
        if (result.status === 'fulfilled') {
            labels[result.value.uuid] = geoZoneToGeoOption(result.value).label;
        }
        return labels;
    }, {});
};

/**
 * The plan's draft carries the latest counts (an exclusion changes them without recomputing), but a
 * computation answers before the plan reloads with it: the more recently computed of the two wins.
 */
const getShownWave = (draftWave: ControlPlanWave | null, computedWave?: ControlPlanWave) => {
    if (!computedWave || (draftWave && draftWave.uuid !== computedWave.uuid)) {
        return draftWave ?? undefined;
    }

    if (!draftWave) {
        return computedWave;
    }

    return (computedWave.computedAt ?? '') > (draftWave.computedAt ?? '') ? computedWave : draftWave;
};

// a draft reopens on its proposal
const getInitialStep = (plan: ControlPlan): Step => (plan.draftWave ? 2 : 1);

const getSortTrackingName = ({ criteria }: ControlPlanWaveInput) => criteria.sort;

// What the agent changed from the defaults, e.g. « PRESCRITS_INCLUS, SCORE_50 »: the criteria nobody touches
// can then be folded away for good.
const getAdvancedTrackingName = (state: CriteriaFormState) =>
    [
        state.validationStatuses.length === 1 ? `ETAT_${state.validationStatuses[0]}` : null,
        state.scoreMin !== DEFAULT_SCORE_MIN ? `SCORE_${Math.round(state.scoreMin * 100)}` : null,
        state.includePrescribed ? 'PRESCRITS_INCLUS' : null,
        state.excludeAuthorizedParcels ? null : 'AUTORISATIONS_INCLUSES',
        state.excludeOfficialReportParcels ? null : 'PV_INCLUS',
        state.minObjectsCount > 1 ? `MIN_OBJETS_${state.minObjectsCount}` : null,
    ]
        .filter(Boolean)
        .join(', ');

const focusField = (form: HTMLFormElement | null, field: string) => {
    const container = form?.querySelector<HTMLElement>(`[${CRITERIA_FIELD_ATTRIBUTE}="${field}"]`);
    // the first box or field, not a « Tout sélectionner » before it
    const control =
        container?.querySelector<HTMLElement>('input, select, textarea') ??
        container?.querySelector<HTMLElement>('button');

    (control ?? container)?.focus({ preventScroll: true });
    scrollBelowHeader(container ?? null);
};

interface EligibleCountProps {
    firstWave: boolean;
    formValid: boolean;
    parcelsCount: number;
    data?: ControlPlanEligibleCount;
    error: ApiError | null;
    pending: boolean;
}

// What the criteria would find now: read before generating, to adjust them without a round trip.
const EligibleCount: React.FC<EligibleCountProps> = ({
    firstWave,
    formValid,
    parcelsCount,
    data,
    error,
    pending,
}: EligibleCountProps) => {
    let main: React.ReactNode;
    let detail: React.ReactNode = null;
    const subject = firstWave ? 'Votre plan' : 'Cette vague';

    if (!formValid) {
        main = 'Complétez les critères pour connaître le nombre de parcelles éligibles.';
    } else if (error && !data) {
        main =
            error.status === 503
                ? 'Le nombre de parcelles éligibles est trop long à calculer sur ce périmètre.'
                : 'Le nombre de parcelles éligibles n’a pas pu être calculé.';
        detail = `Vous pouvez tout de même générer ${firstWave ? 'le plan' : 'la vague'}.`;
    } else if (!data) {
        main = 'Calcul du nombre de parcelles éligibles…';
    } else if (!data.eligibleParcelsCount) {
        main = <b>Aucune parcelle ne répond à ces critères</b>;
        detail = 'Élargissez-les : périmètre, zones, types d’objets ou critères avancés.';
    } else {
        main = (
            <>
                <b>{formatCount(data.eligibleParcelsCount, 'parcelle répond', 'parcelles répondent')}</b> à ces critères
            </>
        );
        detail =
            Number.isInteger(parcelsCount) && parcelsCount > 0 && parcelsCount < data.eligibleParcelsCount
                ? `${subject} en retiendra ${formatBigInt(parcelsCount)}, selon le tri choisi à l’étape suivante.`
                : `${subject} les retiendra toutes.`;
    }

    return (
        <div className={classes.count}>
            <p className={classes['count-main']}>
                {main}
                {pending && data && formValid ? (
                    <span className={classes['count-pending']}> · mise à jour…</span>
                ) : null}
            </p>
            {detail ? <p className={classes['count-detail']}>{detail}</p> : null}
            {/* read once the count settles, not at each step of the debounce */}
            <p className="fr-sr-only" role="status">
                {pending ? null : (
                    <>
                        {main} {detail}
                    </>
                )}
            </p>
        </div>
    );
};

interface ComponentProps {
    plan: ControlPlan;
    // the last wave of the group's previous plan: its criteria prefill the first wave of this one
    previousPlanWave?: ControlPlanWave | null;
    // opened from a button: its title takes the focus
    focusOnMount?: boolean;
    // absent for the first wave: there is no follow-up to go back to yet
    onClose?: () => void;
    // the first wave only: the way out of it is deleting the plan
    onDeletePlan?: () => void;
    onValidated: (report: ControlPlanValidationReport, waveNumber: number) => void;
}

const Component: React.FC<ComponentProps> = ({
    plan,
    previousPlanWave = null,
    focusOnMount = false,
    onClose,
    onDeletePlan,
    onValidated,
}: ComponentProps) => {
    // both steps keep their main action at the bottom of the screen
    useHideSupportWidgets();
    const queryClient = useQueryClient();
    const formRef = useRef<HTMLFormElement>(null);
    const [step, setStep] = useState<Step>(() => getInitialStep(plan));
    const [formState, setFormState] = useState<CriteriaFormState>();
    const [formErrors, setFormErrors] = useState<CriteriaFormErrors>({});
    const [advancedExpanded, setAdvancedExpanded] = useState(false);
    // bumped on each invalid submission: the first invalid field takes the focus once rendered
    const [errorsFocusRequest, setErrorsFocusRequest] = useState(0);
    const [perimeterLabels, setPerimeterLabels] = useState<Record<string, string>>({});
    // the wave just computed, until the plan reloaded with it
    const [computedWave, setComputedWave] = useState<ControlPlanWave>();
    const [abandonOpened, setAbandonOpened] = useState(false);
    // the plan's title takes the focus when the agent comes from the criteria, not when a draft reopens
    const [arrivedFromCriteria, setArrivedFromCriteria] = useState(false);
    const [backToCriteria, setBackToCriteria] = useState(false);
    const wave = getShownWave(plan.draftWave, computedWave);
    // the order of the parcels is picked at the second step: the criteria keep the one picked last
    const sort: ControlPlanSort =
        wave?.criteria.sort ?? plan.lastValidatedWave?.criteria.sort ?? DEFAULT_CONTROL_PLAN_SORT;
    const waveNumber = wave?.number ?? plan.validatedWavesCount + 1;
    const firstWave = waveNumber === 1;
    const steps = getSteps(firstWave);

    const { data: prerequisites } = usePrerequisites(plan.userGroup.uuid);
    const noZone = hasNoZone(prerequisites);

    const { data: options, error: optionsError } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'criteria-options', plan.uuid],
        queryFn: ({ signal }) =>
            api<ControlPlanCriteriaOptions>(controlPlanEndpoints.criteriaOptions(plan.uuid), { signal }),
    });

    // From the draft being edited, else from the last validated wave, else from the previous plan, else the
    // defaults.
    const criteriaSource: ControlPlanWaveInput | null = plan.draftWave ?? plan.lastValidatedWave ?? previousPlanWave;
    useEffect(() => {
        if (!options || formState) {
            return;
        }

        setFormState(getInitialCriteriaFormState(options, criteriaSource?.criteria, criteriaSource?.parcelsCount));
        setPerimeterLabels((labels) => ({ ...getDefaultPerimeterLabels(options), ...labels }));
    }, [options, formState, criteriaSource]);

    const missingCommunesUuids = formState?.communesUuids.filter((uuid) => !perimeterLabels[uuid]) ?? [];
    const missingEpcisUuids = formState?.epcisUuids.filter((uuid) => !perimeterLabels[uuid]) ?? [];
    const { data: fetchedLabels, isLoading: perimeterLabelsLoading } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'perimeter-labels', missingCommunesUuids, missingEpcisUuids],
        queryFn: () => fetchPerimeterLabels(missingCommunesUuids, missingEpcisUuids),
        enabled: missingCommunesUuids.length + missingEpcisUuids.length > 0,
        staleTime: Infinity,
    });
    const labels = useMemo(() => ({ ...fetchedLabels, ...perimeterLabels }), [fetchedLabels, perimeterLabels]);

    // one event per step shown, not per render (StrictMode runs effects twice)
    const trackedStepRef = useRef<Step | null>(null);
    useEffect(() => {
        if (trackedStepRef.current === step) {
            return;
        }
        trackedStepRef.current = step;
        trackControlPlanEvent('Étape affichée', STEP_TRACKING_NAMES[step - 1]);
    }, [step]);

    useEffect(() => {
        if (!errorsFocusRequest) {
            return;
        }

        const field = CRITERIA_FIELDS_ORDER.find((key) => formErrors[key]);
        if (field) {
            focusField(formRef.current, field);
        }
        // only on a new submission: fixing a field must not pull the focus elsewhere
    }, [errorsFocusRequest]);

    const formValid = !!formState && !Object.keys(validateCriteriaFormState(formState)).length;
    // a string: the debounce compares by value, a new object each render would never settle
    const countBody = useMemo(
        () =>
            formState && options && formValid
                ? JSON.stringify({ criteria: criteriaFormStateToInput(formState, options, sort).criteria })
                : '',
        [formState, options, formValid],
    );
    const [debouncedCountBody] = useDebouncedValue(countBody, ELIGIBLE_COUNT_DEBOUNCE_MS);
    const {
        data: eligibleCount,
        error: eligibleCountError,
        isFetching: eligibleCountFetching,
    } = useQuery<ControlPlanEligibleCount, ApiError>({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'eligible-count', plan.uuid, debouncedCountBody],
        queryFn: ({ signal }) =>
            api<ControlPlanEligibleCount>(controlPlanEndpoints.eligibleCount(plan.uuid), {
                method: 'POST',
                body: JSON.parse(debouncedCountBody),
                signal,
            }),
        enabled: step === 1 && !!debouncedCountBody,
        placeholderData: keepPreviousData,
        staleTime: 60_000,
        retry: false,
    });

    const generateMutation = useMutation<ControlPlanWave, ApiError, ControlPlanWaveInput>({
        mutationFn: (input) =>
            wave
                ? api<ControlPlanWave>(controlPlanWaveEndpoints.detail(wave.uuid), { method: 'PATCH', body: input })
                : api<ControlPlanWave>(controlPlanWaveEndpoints.create, {
                      method: 'POST',
                      body: { ...input, controlPlanUuid: plan.uuid },
                  }),
        onSuccess: (computed, input) => {
            trackControlPlanEvent(
                wave ? 'Proposition recalculée' : 'Proposition générée',
                getSortTrackingName(input),
                computed.eligibleParcelsCount,
            );
            trackControlPlanEvent('Nombre de parcelles demandé', undefined, input.parcelsCount);
            if (!computed.eligibleParcelsCount) {
                trackControlPlanEvent('Aucune parcelle éligible', getSortTrackingName(input));
            }
            setComputedWave(computed);
            invalidateControlPlanQueries(queryClient);
            setArrivedFromCriteria(true);
            setStep(2);
        },
        onError: (error) =>
            trackControlPlanError(wave ? 'Recalcul de la proposition' : 'Calcul de la proposition', error),
    });

    const abandonMutation = useMutation<void, ApiError, ControlPlanWave>({
        mutationFn: async (draft) => {
            await api(controlPlanWaveEndpoints.detail(draft.uuid), { method: 'DELETE' });
            // the plan reloaded without its draft, or the follow-up would offer to resume it
            await invalidateControlPlanQueries(queryClient);
        },
        onSuccess: (_, draft) => {
            trackControlPlanEvent('Proposition abandonnée', undefined, draft.number);
            setAbandonOpened(false);
            setComputedWave(undefined);

            if (onClose) {
                onClose();
            } else {
                setStep(1);
            }
        },
        onError: (error) => trackControlPlanError('Abandon de la proposition', error),
    });

    // the sort picks the parcels: the plan is computed again (the exclusions stay)
    const sortMutation = useMutation<ControlPlanWave, ApiError, ControlPlanSort>({
        mutationFn: (nextSort) => {
            if (!wave) {
                throw new Error('Aucune proposition en cours');
            }
            return api<ControlPlanWave>(controlPlanWaveEndpoints.detail(wave.uuid), {
                method: 'PATCH',
                body: { criteria: { ...wave.criteria, sort: nextSort } },
            });
        },
        onSuccess: (computed) => {
            setComputedWave(computed);
            invalidateControlPlanQueries(queryClient);
        },
        onError: (error) => trackControlPlanError('Changement de tri', error),
    });

    const generate = () => {
        if (!formState || !options) {
            return;
        }

        const errors = validateCriteriaFormState(formState);
        setFormErrors(errors);

        if (Object.keys(errors).length) {
            trackControlPlanEvent('Critères à corriger', Object.keys(errors).join(', '));
            if (ADVANCED_FIELDS.some((field) => errors[field])) {
                setAdvancedExpanded(true);
            }
            setErrorsFocusRequest((request) => request + 1);
            return;
        }

        if (!isAdvancedDefault(formState)) {
            trackControlPlanEvent('Critères avancés modifiés', getAdvancedTrackingName(formState));
        }
        generateMutation.mutate(criteriaFormStateToInput(formState, options, sort));
    };

    const workspaceShown = step === 2 && !!wave;
    const openAbandon = () => {
        abandonMutation.reset();
        setAbandonOpened(true);
    };
    // beside the button of the criteria's bar, as the workspace's: the first wave is the plan, a later one a draft
    let binAction: { label: string; onClick: () => void } | null = null;
    if (firstWave && onDeletePlan) {
        binAction = { label: 'Supprimer le plan', onClick: onDeletePlan };
    } else if (onClose && wave) {
        binAction = { label: `Abandonner la vague ${waveNumber}`, onClick: openAbandon };
    }
    const backToFollowUp = () => {
        trackControlPlanEvent('Retour au suivi', STEP_TRACKING_NAMES[step - 1]);
        onClose?.();
    };

    const renderCriteriaStep = () => {
        if (optionsError) {
            return <ErrorAlert error={optionsError} fallback="Les critères n’ont pas pu être chargés." />;
        }

        if (!options || !formState) {
            return <Loader className={classes.loader} />;
        }

        const errorFields = CRITERIA_FIELDS_ORDER.filter((field) => formErrors[field]);

        return (
            <form
                ref={formRef}
                noValidate
                className={classes.form}
                onSubmit={(event) => {
                    event.preventDefault();
                    generate();
                }}
            >
                {!wave && criteriaSource ? (
                    <div className="fr-alert fr-alert--info fr-alert--sm">
                        <p>
                            Les critères {plan.lastValidatedWave ? 'de la vague précédente' : 'de votre plan précédent'}{' '}
                            sont repris : ajustez-les si besoin.
                        </p>
                    </div>
                ) : null}

                <CriteriaForm
                    id={FORM_ID}
                    state={formState}
                    onChange={(state) => {
                        setFormState(state);
                        if (errorFields.length) {
                            setFormErrors(validateCriteriaFormState(state));
                        }
                    }}
                    perimeterLabels={labels}
                    perimeterLabelsLoading={perimeterLabelsLoading}
                    onPerimeterLabelsChange={setPerimeterLabels}
                    options={options}
                    errors={formErrors}
                    advancedExpanded={advancedExpanded}
                    onAdvancedExpandedChange={(expanded) => {
                        if (expanded) {
                            trackControlPlanEvent('Critères avancés dépliés');
                        }
                        setAdvancedExpanded(expanded);
                    }}
                />

                {errorFields.length ? (
                    <div className="fr-alert fr-alert--error fr-alert--sm" role="alert">
                        <p>Certains critères sont à corriger :</p>
                        <ul className={classes['error-list']}>
                            {errorFields.map((field) => (
                                <li key={field}>
                                    <a
                                        href={`#${FORM_ID}-${field}`}
                                        onClick={(event) => {
                                            event.preventDefault();
                                            if (ADVANCED_FIELDS.includes(field)) {
                                                setAdvancedExpanded(true);
                                            }
                                            focusField(formRef.current, field);
                                        }}
                                    >
                                        {CRITERIA_FIELD_LABELS[field]} : {formErrors[field]}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : null}
                {generateMutation.isError ? (
                    <ErrorAlert
                        error={generateMutation.error}
                        fallback={
                            firstWave
                                ? 'Le plan n’a pas pu être calculé, veuillez réessayer.'
                                : 'La vague n’a pas pu être calculée, veuillez réessayer.'
                        }
                    />
                ) : null}

                {/* stays in view while the criteria scroll: the count answers each change */}
                <div className={classes.bar}>
                    <EligibleCount
                        firstWave={firstWave}
                        formValid={formValid}
                        parcelsCount={formState.parcelsCount}
                        data={eligibleCount}
                        error={eligibleCountError}
                        pending={eligibleCountFetching || countBody !== debouncedCountBody}
                    />
                    <div className={classes['bar-actions']}>
                        {binAction ? <BinButton label={binAction.label} onClick={binAction.onClick} /> : null}
                        <button type="submit" className="fr-btn" disabled={generateMutation.isPending || noZone}>
                            {generateMutation.isPending
                                ? `Calcul ${firstWave ? 'du plan' : 'de la vague'}…`
                                : `Générer ${firstWave ? 'le plan' : `la vague ${waveNumber}`}`}
                        </button>
                    </div>
                </div>
            </form>
        );
    };

    const renderStep = () => {
        if (step === 1) {
            return renderCriteriaStep();
        }

        if (!wave) {
            return (
                <div className="fr-alert fr-alert--info fr-alert--sm">
                    <p>Rien n’est encore généré : définissez d’abord les critères.</p>
                    <button type="button" className="fr-btn fr-btn--sm fr-mt-1w" onClick={() => setStep(1)}>
                        Définir les critères
                    </button>
                </div>
            );
        }

        return (
            <PlanWorkspace
                plan={plan}
                wave={wave}
                steps={steps}
                criteria={
                    options
                        ? getCriteriaSummary(
                              getInitialCriteriaFormState(options, wave.criteria, wave.parcelsCount),
                              options,
                              labels,
                          )
                        : undefined
                }
                sortPending={sortMutation.isPending}
                sortError={sortMutation.isError ? sortMutation.error : null}
                onSortChange={(nextSort) => sortMutation.mutate(nextSort)}
                onEditCriteria={() => {
                    trackControlPlanEvent('Retour aux critères');
                    setBackToCriteria(true);
                    setStep(1);
                }}
                onAbandon={onClose ? openAbandon : undefined}
                onDeletePlan={onDeletePlan}
                onBack={onClose ? backToFollowUp : undefined}
                focusOnMount={arrivedFromCriteria || focusOnMount}
                onValidated={(report) => onValidated(report, wave.number)}
            />
        );
    };

    return (
        <section
            className={classes.container}
            aria-label={firstWave ? 'Préparation du plan' : `Préparation de la vague ${waveNumber}`}
        >
            {/* the workspace carries it in its own column, beside the map */}
            {onClose && !workspaceShown ? (
                <button
                    type="button"
                    className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-line fr-btn--icon-left"
                    onClick={backToFollowUp}
                >
                    Retour au suivi du plan
                </button>
            ) : null}
            {/* the second step heads its own workspace */}
            {step === 1 ? (
                <Stepper
                    steps={steps}
                    currentStep={step}
                    titleAs="h2"
                    statePrefix={firstWave ? undefined : `Vague ${waveNumber}`}
                    focusOnMount={focusOnMount || backToCriteria}
                />
            ) : null}
            {renderStep()}

            <ConfirmModal
                opened={abandonOpened}
                title={`Abandonner la vague ${waveNumber}`}
                confirmLabel="Abandonner la vague"
                pending={abandonMutation.isPending}
                error={abandonMutation.isError ? abandonMutation.error : null}
                errorFallback="La vague n’a pas été abandonnée, veuillez réessayer."
                onConfirm={() => wave && abandonMutation.mutate(wave)}
                onClose={() => setAbandonOpened(false)}
            >
                <p>
                    Les parcelles proposées par cette vague ne sont pas ajoutées au plan, aucun statut n’est modifié.
                    Celles que vous avez écartées le restent.
                </p>
            </ConfirmModal>
        </section>
    );
};

export default Component;
