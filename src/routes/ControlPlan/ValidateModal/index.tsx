import React from 'react';

import { controlPlanWaveEndpoints } from '@/api/endpoints';
import { ControlPlanValidationReport, ControlPlanWave } from '@/models/control-plan';
import ConfirmModal from '@/routes/ControlPlan/ConfirmModal';
import {
    formatCount,
    invalidateControlPlanQueries,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import api, { ApiError } from '@/utils/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import classes from './index.module.scss';

interface ComponentProps {
    opened: boolean;
    wave: ControlPlanWave;
    onClose: () => void;
    onValidated: (report: ControlPlanValidationReport) => void;
}

// What the validation does, said before the one button that does it.
const Component: React.FC<ComponentProps> = ({ opened, wave, onClose, onValidated }: ComponentProps) => {
    const queryClient = useQueryClient();
    const { proposal } = wave;
    const firstWave = wave.number === 1;

    const mutation = useMutation<ControlPlanValidationReport, ApiError>({
        mutationFn: () =>
            api<ControlPlanValidationReport>(controlPlanWaveEndpoints.validate(wave.uuid), { method: 'POST' }),
        onSuccess: async (report) => {
            trackControlPlanEvent('Plan validé', String(wave.number), report.plannedParcelsCount);
            // the follow-up mounts on the validated plan, never on the draft it replaces
            await invalidateControlPlanQueries(queryClient, { detections: true });
            onValidated(report);
        },
        onError: (error) => trackControlPlanError('Validation du plan', error),
    });

    return (
        <ConfirmModal
            opened={opened}
            title={firstWave ? 'Valider le plan de contrôle' : 'Ajouter ces parcelles au plan'}
            confirmLabel={firstWave ? 'Valider le plan' : 'Ajouter au plan'}
            pending={mutation.isPending}
            error={mutation.isError ? mutation.error : null}
            errorFallback={
                firstWave
                    ? 'Le plan n’a pas été validé, veuillez réessayer.'
                    : 'Les parcelles n’ont pas été ajoutées au plan, veuillez réessayer.'
            }
            onConfirm={() => mutation.mutate()}
            onClose={() => {
                mutation.reset();
                onClose();
            }}
        >
            <p className={classes.lead}>
                {firstWave ? 'Votre plan comptera ' : `La vague ${wave.number} ajoutera à votre plan `}
                <b>{formatCount(proposal.proposedCount, 'parcelle')}</b>&nbsp;:{' '}
                {proposal.proposedCount > 1 ? 'leurs' : 'ses'} <b>{formatCount(proposal.objectsCount, 'objet')}</b>{' '}
                {proposal.objectsCount > 1 ? 'passeront' : 'passera'} «&nbsp;À&nbsp;contrôler&nbsp;».
            </p>
            <ul className={classes.list}>
                {proposal.unverifiedObjectsCount ? (
                    <li>
                        {formatCount(
                            proposal.unverifiedObjectsCount,
                            'objet encore «\u00a0Non vérifié\u00a0» passera',
                            'objets encore «\u00a0Non vérifié\u00a0» passeront',
                        )}{' '}
                        «&nbsp;Suspect&nbsp;».
                    </li>
                ) : null}
                <li>Les objets déjà en cours de contrôle ou de procédure gardent leur statut.</li>
                <li>Vous pourrez retirer une parcelle du plan à tout moment.</li>
            </ul>
        </ConfirmModal>
    );
};

export default Component;
