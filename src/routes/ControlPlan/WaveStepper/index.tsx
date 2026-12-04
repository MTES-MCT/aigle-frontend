import React, { useEffect, useMemo, useRef, useState } from 'react';

import { controlPlanEndpoints, controlPlanWaveEndpoints } from '@/api/endpoints';
import Stepper from '@/components/dsfr/Stepper';
import Loader from '@/components/ui/Loader';
import { useHideSupportWidgets } from '@/hooks/useHideSupportWidgets';
import {
    ControlPlan,
    ControlPlanCollectivityOption,
    ControlPlanCriteriaOptions,
    ControlPlanEligibleCount,
    ControlPlanEligibleCountInput,
    ControlPlanValidationReport,
    ControlPlanWave,
    ControlPlanWaveInput,
} from '@/models/control-plan';
import BinButton from '@/routes/ControlPlan/BinButton';
import ConfirmModal from '@/routes/ControlPlan/ConfirmModal';
import {
    CRITERIA_FIELD_ATTRIBUTE,
    CRITERIA_FIELD_LABELS,
    CRITERIA_FIELDS_ORDER,
    CriteriaFormErrors,
    CriteriaFormState,
    criteriaFormStateToInput,
    getCriteriaSummary,
    getInitialCriteriaFormState,
    getTakenBy,
    toEditableCriteriaFormState,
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
import { scrollBelowHeader } from '@/utils/html';
import { useDebouncedValue } from '@mantine/hooks';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import classes from './index.module.scss';

const STEP_TRACKING_NAMES = ['CRITERIA', 'PLAN'];

// The first wave is the plan itself; the next ones add parcels to it and are called by their number.
const getSteps = (firstWave: boolean) => [
    'Définissez vos priorités',
    firstWave ? 'Votre plan de contrôle' : 'Parcelles à ajouter',
];

const FORM_ID = 'control-plan-criteria';

// the count waits for the agent to stop changing the criteria: each one costs a few seconds of computation
const ELIGIBLE_COUNT_DEBOUNCE_MS = 800;

type Step = 1 | 2;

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
const getInitialStep = (plan?: ControlPlan): Step => (plan?.draftWave ? 2 : 1);

const getSortTrackingName = ({ criteria }: ControlPlanWaveInput) => criteria.sort;

// What the agent included of « Autres critères », e.g. « PROCEDURE_ANY, AUTORISATION_ANY ».
const getOtherCriteriaTrackingName = ({ officialReportParcels, authorizedParcels }: CriteriaFormState) =>
    [
        officialReportParcels === 'WITHOUT' ? null : `PROCEDURE_${officialReportParcels}`,
        authorizedParcels === 'WITHOUT' ? null : `AUTORISATION_${authorizedParcels}`,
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
    // a plan of the group already runs on the picked collectivity
    taken: boolean;
    parcelsCount: number;
    data?: ControlPlanEligibleCount;
    error: ApiError | null;
    pending: boolean;
}

// What the criteria would find now: read before generating, to adjust them without a round trip.
const EligibleCount: React.FC<EligibleCountProps> = ({
    firstWave,
    formValid,
    taken,
    parcelsCount,
    data,
    error,
    pending,
}: EligibleCountProps) => {
    let main: React.ReactNode;
    let detail: React.ReactNode = null;
    const subject = firstWave ? 'Votre plan' : 'Cette vague';

    if (taken) {
        main = 'Un plan est déjà en cours sur cette collectivité.';
        detail = 'Ouvrez-le, ou choisissez une autre commune ou un autre EPCI.';
    } else if (!formValid) {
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
        detail = 'Élargissez-les\u00a0: zones à enjeux, types d’objets ou autres critères.';
    } else {
        main = (
            <>
                <b>{formatCount(data.eligibleParcelsCount, 'parcelle répond', 'parcelles répondent')}</b> à ces critères
            </>
        );
        detail =
            Number.isInteger(parcelsCount) && parcelsCount > 0 && parcelsCount < data.eligibleParcelsCount
                ? `${subject} en retiendra ${formatBigInt(parcelsCount)}, selon le classement choisi.`
                : `${subject} ${data.eligibleParcelsCount > 1 ? 'les retiendra toutes' : 'la retiendra'}.`;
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
    userGroupUuid: string;
    // none for a new plan: it is created with its first wave
    plan?: ControlPlan;
    // the last wave of the group's previous plan: its criteria prefill the first wave of this one
    previousPlanWave?: ControlPlanWave | null;
    // a new plan asked for on a collectivity (an object's sheet on the map)
    requestedCollectivity?: ControlPlanCollectivityOption | null;
    // opened from a button: its title takes the focus
    focusOnMount?: boolean;
    // a later wave only: back to the follow-up
    onClose?: () => void;
    // back to the group's plans (a new plan is then dropped)
    onBackToPlans?: () => void;
    // the first wave of a plan: the way out of it is deleting the plan
    onDeletePlan?: () => void;
    // a new plan computed: the page shows it from now on
    onCreated?: (plan: ControlPlan) => void;
    // the plan already running on the picked collectivity
    onOpenPlan: (planUuid: string) => void;
    onValidated: (report: ControlPlanValidationReport, waveNumber: number) => void;
}

const Component: React.FC<ComponentProps> = ({
    userGroupUuid,
    plan: givenPlan,
    previousPlanWave = null,
    requestedCollectivity = null,
    focusOnMount = false,
    onClose,
    onBackToPlans,
    onDeletePlan,
    onCreated,
    onOpenPlan,
    onValidated,
}: ComponentProps) => {
    // both steps keep their main action at the bottom of the screen
    useHideSupportWidgets();
    const queryClient = useQueryClient();
    const formRef = useRef<HTMLFormElement>(null);
    // a new plan is created by its first computation: a failed one leaves it to retry on
    const [createdPlan, setCreatedPlan] = useState<ControlPlan>();
    const plan = givenPlan ?? createdPlan;
    const [step, setStep] = useState<Step>(() => getInitialStep(givenPlan));
    const [formState, setFormState] = useState<CriteriaFormState>();
    const [formErrors, setFormErrors] = useState<CriteriaFormErrors>({});
    // bumped on each invalid submission: the first invalid field takes the focus once rendered
    const [errorsFocusRequest, setErrorsFocusRequest] = useState(0);
    // the wave just computed, until the plan reloaded with it
    const [computedWave, setComputedWave] = useState<ControlPlanWave>();
    const [abandonOpened, setAbandonOpened] = useState(false);
    // the plan's title takes the focus when the agent comes from the criteria, not when a draft reopens
    const [arrivedFromCriteria, setArrivedFromCriteria] = useState(false);
    const [backToCriteria, setBackToCriteria] = useState(false);
    const wave = getShownWave(plan?.draftWave ?? null, computedWave);
    const waveNumber = wave?.number ?? (plan?.validatedWavesCount ?? 0) + 1;
    const firstWave = waveNumber === 1;
    const steps = getSteps(firstWave);

    const { data: prerequisites } = usePrerequisites(userGroupUuid);
    const noZone = hasNoZone(prerequisites);

    const { data: options, error: optionsError } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'criteria-options', userGroupUuid],
        queryFn: ({ signal }) =>
            api<ControlPlanCriteriaOptions>(controlPlanEndpoints.criteriaOptions, {
                params: { userGroupUuid },
                signal,
            }),
    });

    // From the draft being edited, else from the last validated wave, else from the previous plan, else the
    // defaults.
    const criteriaSource: ControlPlanWaveInput | null = plan?.draftWave ?? plan?.lastValidatedWave ?? previousPlanWave;
    useEffect(() => {
        if (!options || formState) {
            return;
        }

        setFormState(
            toEditableCriteriaFormState(
                getInitialCriteriaFormState(options, {
                    criteria: criteriaSource?.criteria,
                    parcelsCount: criteriaSource?.parcelsCount,
                    collectivity: plan?.collectivity,
                    requestedCollectivity,
                }),
            ),
        );
    }, [options, formState, criteriaSource, plan, requestedCollectivity]);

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

    const formValid = !!formState && !Object.keys(validateCriteriaFormState(formState, plan?.uuid)).length;
    // a string: the debounce compares by value, a new object each render would never settle
    const countBody = useMemo(() => {
        if (!formState?.collectivity || !options || !formValid) {
            return '';
        }

        const body: ControlPlanEligibleCountInput = {
            userGroupUuid,
            collectivityUuid: formState.collectivity.uuid,
            controlPlanUuid: plan?.uuid,
            criteria: criteriaFormStateToInput(formState, options).criteria,
        };
        return JSON.stringify(body);
    }, [formState, options, formValid, userGroupUuid, plan?.uuid]);
    const [debouncedCountBody] = useDebouncedValue(countBody, ELIGIBLE_COUNT_DEBOUNCE_MS);
    const {
        data: eligibleCount,
        error: eligibleCountError,
        isFetching: eligibleCountFetching,
    } = useQuery<ControlPlanEligibleCount, ApiError>({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'eligible-count', debouncedCountBody],
        queryFn: ({ signal }) =>
            api<ControlPlanEligibleCount>(controlPlanEndpoints.eligibleCount, {
                method: 'POST',
                body: JSON.parse(debouncedCountBody),
                signal,
            }),
        enabled: step === 1 && !!debouncedCountBody,
        placeholderData: keepPreviousData,
        staleTime: 60_000,
        retry: false,
    });

    const generateMutation = useMutation<
        { computed: ControlPlanWave; target: ControlPlan },
        ApiError,
        { input: ControlPlanWaveInput; collectivityUuid: string }
    >({
        mutationFn: async ({ input, collectivityUuid }) => {
            let target = plan;
            let draft = wave;

            if (!target) {
                target = await api<ControlPlan>(controlPlanEndpoints.create, {
                    method: 'POST',
                    body: { userGroupUuid, collectivityUuid },
                });
                setCreatedPlan(target);
            } else if (target.collectivity?.uuid !== collectivityUuid) {
                // the draft and its exclusions were the previous collectivity's: the API drops them
                target = await api<ControlPlan>(controlPlanEndpoints.detail(target.uuid), {
                    method: 'PATCH',
                    body: { collectivityUuid },
                });
                if (createdPlan) {
                    setCreatedPlan(target);
                }
                setComputedWave(undefined);
                draft = undefined;
            }

            const computed = draft
                ? await api<ControlPlanWave>(controlPlanWaveEndpoints.detail(draft.uuid), {
                      method: 'PATCH',
                      body: input,
                  })
                : await api<ControlPlanWave>(controlPlanWaveEndpoints.create, {
                      method: 'POST',
                      body: { ...input, controlPlanUuid: target.uuid },
                  });
            return { computed, target };
        },
        onSuccess: async ({ computed, target }, { input }) => {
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
            await invalidateControlPlanQueries(queryClient);

            if (!givenPlan && onCreated) {
                onCreated(target);
                return;
            }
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

    const generate = () => {
        if (!formState || !options) {
            return;
        }

        const errors = validateCriteriaFormState(formState, plan?.uuid);
        setFormErrors(errors);

        if (Object.keys(errors).length || !formState.collectivity) {
            trackControlPlanEvent('Critères à corriger', Object.keys(errors).join(', '));
            setErrorsFocusRequest((request) => request + 1);
            return;
        }

        const otherCriteria = getOtherCriteriaTrackingName(formState);
        if (otherCriteria) {
            trackControlPlanEvent('Autres critères modifiés', otherCriteria);
        }
        generateMutation.mutate({
            input: criteriaFormStateToInput(formState, options),
            collectivityUuid: formState.collectivity.uuid,
        });
    };

    const workspaceShown = step === 2 && !!wave && !!plan;
    const openAbandon = () => {
        abandonMutation.reset();
        setAbandonOpened(true);
    };
    // beside the button of the criteria's bar, as the workspace's: the first wave is the plan, a later one a draft
    let binAction: { label: string; onClick: () => void } | null = null;
    if (firstWave && givenPlan && onDeletePlan) {
        binAction = { label: 'Supprimer le plan', onClick: onDeletePlan };
    } else if (onClose && wave) {
        binAction = { label: `Abandonner la vague ${waveNumber}`, onClick: openAbandon };
    }
    const backToFollowUp = () => {
        trackControlPlanEvent('Retour au suivi', STEP_TRACKING_NAMES[step - 1]);
        onClose?.();
    };
    // a later wave goes back to the plan's follow-up, the first one (or a new plan) to the group's plans
    let back: { label: string; onClick: () => void } | null = null;
    if (onClose) {
        back = { label: 'Retour au suivi du plan', onClick: backToFollowUp };
    } else if (onBackToPlans) {
        back = {
            label: 'Retour aux plans de contrôle',
            onClick: () => {
                trackControlPlanEvent('Retour aux plans', STEP_TRACKING_NAMES[step - 1]);
                onBackToPlans();
            },
        };
    }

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
                            Les critères{' '}
                            {plan?.lastValidatedWave ? 'de la vague précédente' : 'de votre plan précédent'} sont
                            repris&nbsp;: ajustez-les si besoin.
                        </p>
                    </div>
                ) : null}

                <CriteriaForm
                    id={FORM_ID}
                    state={formState}
                    onChange={(state) => {
                        setFormState(state);
                        if (errorFields.length) {
                            setFormErrors(validateCriteriaFormState(state, plan?.uuid));
                        }
                    }}
                    options={options}
                    errors={formErrors}
                    userGroupUuid={userGroupUuid}
                    planUuid={plan?.uuid}
                    collectivityLocked={!!plan?.validatedWavesCount}
                    onOpenPlan={onOpenPlan}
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
                        taken={!!getTakenBy(formState, plan?.uuid)}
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

        if (!wave || !plan) {
            return (
                <div className="fr-alert fr-alert--info fr-alert--sm">
                    <p>Rien n’est encore généré&nbsp;: définissez d’abord les critères.</p>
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
                              getInitialCriteriaFormState(options, { criteria: wave.criteria }),
                              options,
                              plan.collectivity,
                          )
                        : undefined
                }
                onEditCriteria={() => {
                    trackControlPlanEvent('Retour aux critères');
                    setBackToCriteria(true);
                    setStep(1);
                }}
                onAbandon={onClose ? openAbandon : undefined}
                onDeletePlan={onDeletePlan}
                back={back}
                focusOnMount={arrivedFromCriteria || focusOnMount}
                onValidated={(report) => onValidated(report, wave.number)}
            />
        );
    };

    let sectionLabel = `Préparation de la vague ${waveNumber}`;
    if (!plan) {
        sectionLabel = 'Nouveau plan de contrôle';
    } else if (firstWave) {
        sectionLabel = 'Préparation du plan';
    }

    return (
        <section className={classes.container} aria-label={sectionLabel}>
            {/* the workspace carries it in its own column, beside the map */}
            {back && !workspaceShown ? (
                <button
                    type="button"
                    className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-line fr-btn--icon-left"
                    onClick={back.onClick}
                >
                    {back.label}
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
