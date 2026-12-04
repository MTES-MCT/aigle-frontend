import React, { useState } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import { ControlPlan, ControlPlanValidationReport, ControlPlanWave } from '@/models/control-plan';
import ConfirmModal from '@/routes/ControlPlan/ConfirmModal';
import { useControlPlanLayout } from '@/routes/ControlPlan/layout-context';
import PlanFollowUp from '@/routes/ControlPlan/PlanFollowUp';
import {
    formatCount,
    formatTimestampDay,
    invalidateControlPlanQueries,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import WaveStepper from '@/routes/ControlPlan/WaveStepper';
import api, { ApiError } from '@/utils/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import classes from './index.module.scss';

type PlanAction = 'close' | 'delete';

// What the page says once the plan is gone.
export interface EndedPlan {
    action: PlanAction;
    name: string;
    toControl: number;
}

interface ComponentProps {
    plan: ControlPlan;
    // the last wave of the group's previous plan: its criteria prefill this plan's first wave
    previousPlanWave?: ControlPlanWave | null;
    // just created: its first step takes the focus
    focusOnMount?: boolean;
    onEnded: (endedPlan: EndedPlan) => void;
    onBackToPlans: () => void;
    // another plan of the group, running on the collectivity picked
    onOpenPlan: (planUuid: string) => void;
}

const Component: React.FC<ComponentProps> = ({
    plan,
    previousPlanWave = null,
    focusOnMount = false,
    onEnded,
    onBackToPlans,
    onOpenPlan,
}: ComponentProps) => {
    const queryClient = useQueryClient();
    const { workspace } = useControlPlanLayout();
    // the stepper reopens on the draft left in progress
    const [waveOpened, setWaveOpened] = useState(() => !!plan.draftWave);
    const [validationReport, setValidationReport] = useState<{
        report: ControlPlanValidationReport;
        waveNumber: number;
    }>();
    const [pendingAction, setPendingAction] = useState<PlanAction>();
    // the stepper opened from a button takes the focus; closing it gives it back to the follow-up
    const [waveOpenedByUser, setWaveOpenedByUser] = useState(focusOnMount);
    const [waveClosedByUser, setWaveClosedByUser] = useState(false);

    // nothing to follow before the first wave: the stepper is the plan
    const firstWave = plan.validatedWavesCount === 0;
    const stepperShown = plan.canEdit && !validationReport && (waveOpened || firstWave);
    const planAction: PlanAction = firstWave ? 'delete' : 'close';

    const actionMutation = useMutation<unknown, ApiError, PlanAction>({
        mutationFn: (action) =>
            action === 'close'
                ? api(controlPlanEndpoints.close(plan.uuid), { method: 'POST' })
                : api(controlPlanEndpoints.detail(plan.uuid), { method: 'DELETE' }),
        onSuccess: (_, action) => {
            trackControlPlanEvent(
                action === 'close' ? 'Plan clôturé' : 'Plan supprimé',
                undefined,
                plan.counters.planned,
            );
            setPendingAction(undefined);
            onEnded({ action, name: plan.name, toControl: plan.counters.toControl });
            // a closed plan leaves the « Mon plan de contrôle » filter
            invalidateControlPlanQueries(queryClient, { detections: action === 'close' });
        },
        onError: (error, action) =>
            trackControlPlanError(action === 'close' ? 'Clôture du plan' : 'Suppression du plan', error),
    });

    const openPlanAction = () => {
        actionMutation.reset();
        setPendingAction(planAction);
    };

    return (
        <section className={classes.container} aria-label="Plan de contrôle en cours">
            <div className={workspace ? 'fr-hidden' : classes.meta}>
                <p className={classes['meta-text']}>
                    {plan.name} · créé le {formatTimestampDay(plan.createdAt)}
                </p>

                {/* the first wave carries « Supprimer le plan » beside its button */}
                {plan.canEdit && !firstWave ? (
                    <button
                        type="button"
                        className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-btn--icon-left fr-icon-close-circle-line"
                        onClick={openPlanAction}
                    >
                        Clôturer le plan
                    </button>
                ) : null}
            </div>

            {stepperShown ? (
                <WaveStepper
                    userGroupUuid={plan.userGroup.uuid}
                    plan={plan}
                    previousPlanWave={previousPlanWave}
                    focusOnMount={waveOpenedByUser}
                    // the first wave is the plan: leaving it is deleting the plan
                    onDeletePlan={firstWave ? openPlanAction : undefined}
                    onBackToPlans={onBackToPlans}
                    onOpenPlan={onOpenPlan}
                    onClose={
                        firstWave
                            ? undefined
                            : () => {
                                  setWaveOpened(false);
                                  setWaveClosedByUser(true);
                              }
                    }
                    onValidated={(report, waveNumber) => {
                        setValidationReport({ report, waveNumber });
                        setWaveOpened(false);
                    }}
                />
            ) : (
                <PlanFollowUp
                    plan={plan}
                    focusOnMount={waveClosedByUser}
                    validationReport={validationReport?.report}
                    validatedWaveNumber={validationReport?.waveNumber}
                    onDismissValidationReport={() => setValidationReport(undefined)}
                    onResumeWave={() => {
                        setValidationReport(undefined);
                        setWaveOpenedByUser(true);
                        setWaveClosedByUser(false);
                        setWaveOpened(true);
                    }}
                    onClosePlan={openPlanAction}
                    onBackToPlans={onBackToPlans}
                />
            )}

            <ConfirmModal
                opened={!!pendingAction}
                title={pendingAction === 'delete' ? 'Supprimer le plan de contrôle' : 'Clôturer le plan de contrôle'}
                confirmLabel={pendingAction === 'delete' ? 'Supprimer le plan' : 'Clôturer le plan'}
                pending={actionMutation.isPending}
                error={actionMutation.isError ? actionMutation.error : null}
                errorFallback="L’opération a échoué, veuillez réessayer."
                onConfirm={() => pendingAction && actionMutation.mutate(pendingAction)}
                onClose={() => setPendingAction(undefined)}
            >
                {pendingAction === 'delete' ? (
                    <p>
                        Aucune parcelle n’a encore été validée&nbsp;: le plan est supprimé, sans modifier aucun statut.
                    </p>
                ) : (
                    <>
                        <p>
                            Le plan rejoint les plans clôturés
                            {plan.draftWave
                                ? ` et la vague ${plan.draftWave.number} en préparation est abandonnée`
                                : ''}
                            . Vous pourrez ensuite créer un nouveau plan sur{' '}
                            {plan.collectivity ? plan.collectivity.name : 'cette collectivité'}.
                        </p>
                        {plan.counters.toControl ? (
                            <p>
                                {formatCount(plan.counters.toControl, 'parcelle reste', 'parcelles restent')}{' '}
                                «&nbsp;À&nbsp;contrôler&nbsp;» :{' '}
                                {plan.counters.toControl > 1
                                    ? 'elles gardent ce statut, et votre prochain plan pourra les reprendre.'
                                    : 'elle garde ce statut, et votre prochain plan pourra la reprendre.'}
                            </p>
                        ) : null}
                    </>
                )}
            </ConfirmModal>
        </section>
    );
};

export default Component;
