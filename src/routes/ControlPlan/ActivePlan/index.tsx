import React, { useState } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import { ControlPlan, ControlPlanValidationReport } from '@/models/control-plan';
import ConfirmModal from '@/routes/ControlPlan/ConfirmModal';
import FollowUp from '@/routes/ControlPlan/FollowUp';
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

interface ComponentProps {
    plan: ControlPlan;
    // just created: its first step takes the focus
    focusOnMount?: boolean;
}

const Component: React.FC<ComponentProps> = ({ plan, focusOnMount = false }: ComponentProps) => {
    const queryClient = useQueryClient();
    // the stepper reopens on the draft left in progress
    const [waveOpened, setWaveOpened] = useState(() => !!plan.draftWave);
    const [validationReport, setValidationReport] = useState<ControlPlanValidationReport>();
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
            // a closed plan leaves the « Mon plan de contrôle » filter
            invalidateControlPlanQueries(queryClient, { detections: action === 'close' });
        },
        onError: (error, action) =>
            trackControlPlanError(action === 'close' ? 'Clôture du plan' : 'Suppression du plan', error),
    });

    return (
        <section className={classes.container} aria-label="Plan de contrôle en cours">
            <div className={classes.meta}>
                <p className={classes['meta-text']}>Plan créé le {formatTimestampDay(plan.createdAt)}</p>
                {plan.canEdit ? (
                    <button
                        type="button"
                        className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-btn--icon-left fr-icon-close-circle-line"
                        onClick={() => {
                            actionMutation.reset();
                            setPendingAction(planAction);
                        }}
                    >
                        {firstWave ? 'Supprimer le plan' : 'Clôturer le plan'}
                    </button>
                ) : null}
            </div>

            {stepperShown ? (
                <WaveStepper
                    plan={plan}
                    focusOnMount={waveOpenedByUser}
                    onClose={
                        firstWave
                            ? undefined
                            : () => {
                                  setWaveOpened(false);
                                  setWaveClosedByUser(true);
                              }
                    }
                    onValidated={(report) => {
                        setValidationReport(report);
                        setWaveOpened(false);
                    }}
                />
            ) : (
                <FollowUp
                    plan={plan}
                    focusOnMount={waveClosedByUser}
                    validationReport={validationReport}
                    onDismissValidationReport={() => setValidationReport(undefined)}
                    onOpenWave={() => {
                        setValidationReport(undefined);
                        setWaveOpenedByUser(true);
                        setWaveClosedByUser(false);
                        setWaveOpened(true);
                    }}
                />
            )}

            <ConfirmModal
                opened={!!pendingAction}
                title={pendingAction === 'delete' ? 'Supprimer le plan de contrôle' : 'Clôturer le plan de contrôle'}
                confirmLabel={pendingAction === 'delete' ? 'Supprimer' : 'Clôturer'}
                pending={actionMutation.isPending}
                error={actionMutation.isError ? actionMutation.error : null}
                errorFallback="L’opération a échoué, veuillez réessayer."
                onConfirm={() => pendingAction && actionMutation.mutate(pendingAction)}
                onClose={() => setPendingAction(undefined)}
            >
                {pendingAction === 'delete' ? (
                    <p>
                        Aucune parcelle n’a encore été validée : le plan est supprimé
                        {plan.draftWave ? ' avec la proposition en cours' : ''}, sans modifier aucun statut.
                    </p>
                ) : (
                    <>
                        <p>
                            Le plan rejoint les plans clôturés
                            {plan.draftWave ? ' et la proposition en cours est abandonnée' : ''}. Vous pourrez ensuite
                            créer un nouveau plan.
                        </p>
                        {plan.counters.toControl ? (
                            <p>
                                {formatCount(plan.counters.toControl, 'parcelle reste', 'parcelles restent')}{' '}
                                «&nbsp;À&nbsp;contrôler&nbsp;» :{' '}
                                {plan.counters.toControl > 1
                                    ? 'elles gardent ce statut et apparaîtront'
                                    : 'elle garde ce statut et apparaîtra'}{' '}
                                dans les «&nbsp;Autres parcelles à contrôler&nbsp;» du prochain plan.
                            </p>
                        ) : null}
                    </>
                )}
            </ConfirmModal>
        </section>
    );
};

export default Component;
