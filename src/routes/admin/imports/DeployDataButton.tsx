import React, { useState } from 'react';

import Checkbox from '@/components/dsfr/Checkbox';
import CheckboxGroup from '@/components/dsfr/CheckboxGroup';
import Modal from '@/components/dsfr/Modal';
import { notify } from '@/components/dsfr/Toaster/notify';
import { DataDeploymentBatch, DataDeploymentRunResult, DataDeploymentZaeLayer } from '@/models/data-deployment';
import api, { ApiError } from '@/utils/api';
import { useDisclosure } from '@mantine/hooks';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';
import { OVERRIDE_DESCRIPTION } from './shared';
import { invalidateDeploymentLists } from './utils';

// as in the map filters: « Tout désélectionner » while one is checked, « Tout sélectionner » once none is
const SelectAllButton: React.FC<{ allIds: string[]; selectedIds: string[]; onChange: (ids: string[]) => void }> = ({
    allIds,
    selectedIds,
    onChange,
}) => (
    <button
        type="button"
        className={clsx('fr-btn fr-btn--tertiary-no-outline fr-btn--sm', classes['select-all'])}
        onClick={() => onChange(selectedIds.length ? [] : allIds)}
    >
        {selectedIds.length ? 'Tout désélectionner' : 'Tout sélectionner'}
    </button>
);

interface ComponentProps {
    // null: nothing to deploy onto, the button stays disabled with `unavailableReason`
    endpoint: string | null;
    unavailableReason?: string;
    targetName: string | null;
    batches: DataDeploymentBatch[];
    zaeLayers: DataDeploymentZaeLayer[];
    label?: string;
}

// Deploy a collectivity's data (whole geozone or plan): pick the batches and zae layers in a
// modal, everything checked by default.
const Component: React.FC<ComponentProps> = ({
    endpoint,
    unavailableReason,
    targetName,
    batches,
    zaeLayers,
    label = 'Déployer les données',
}) => {
    const queryClient = useQueryClient();
    const [confirmOpened, { open, close }] = useDisclosure(false);

    // the checkboxes work in strings; ids are numbers
    const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
    const [selectedZaeIds, setSelectedZaeIds] = useState<string[]>([]);
    const [overrideCustomZones, setOverrideCustomZones] = useState(false);

    // an already-deployed zae layer is skipped by the import unless it is overridden
    const someZaeAlreadyDeployed = zaeLayers.some((zae) => zae.deployStatus === 'DEPLOYED');

    const allBatchIds = batches.map((batch) => String(batch.id));
    const allZaeIds = zaeLayers.map((zae) => String(zae.id));

    const openModal = () => {
        setSelectedBatchIds(allBatchIds);
        setSelectedZaeIds(allZaeIds);
        setOverrideCustomZones(someZaeAlreadyDeployed);
        open();
    };

    const mutation = useMutation<DataDeploymentRunResult, ApiError<{ detail?: string }>, void>({
        mutationFn: () =>
            endpoint
                ? api<DataDeploymentRunResult>(endpoint, {
                      method: 'POST',
                      // only the checked batches / zae layers are deployed
                      body: {
                          batchIds: selectedBatchIds.map(Number),
                          zaeLayerIds: selectedZaeIds.map(Number),
                          overrideCustomZones,
                      },
                  })
                : Promise.reject(new Error(unavailableReason ?? 'Déploiement impossible')),
        onSuccess: (result) => {
            close();
            const skipped = result.skippedBatches.length ? ` ${result.skippedBatches.length} batch(s) ignoré(s).` : '';
            notify({
                type: 'success',
                title: 'Déploiement lancé',
                message:
                    `${result.tileSetsCreated.length} fond(s) de carte créé(s), ` +
                    `${result.queuedCommands.length} commande(s) en file d'attente.${skipped}`,
            });
            // imports run async on the queue, so statuses won't flip yet; refetch
            // anyway so a DEPLOYMENT_RUNNING already in flight is reflected
            invalidateDeploymentLists(queryClient);
        },
        onError: (error) => {
            notify({
                type: 'error',
                title: 'Erreur lors du déploiement',
                message: error.body?.detail ?? error.message,
            });
        },
    });

    const deploying = mutation.status === 'pending';
    // Don't let a deployment be stacked. Batch statuses only flip to DEPLOYMENT_RUNNING
    // once the queued import_detections actually runs (much later, behind the FIFO queue),
    // so also stay disabled once we've launched one this session (mutation.isSuccess).
    const running = mutation.isSuccess || batches.some((batch) => batch.deployStatus === 'DEPLOYMENT_RUNNING');
    const disabledReason = !endpoint
        ? unavailableReason
        : running
          ? 'Un déploiement est déjà en cours ou vient d’être lancé'
          : undefined;

    return (
        <>
            <div className={classes['row-actions']}>
                <button
                    type="button"
                    className="fr-btn fr-btn--icon-left fr-icon-send-plane-line"
                    onClick={openModal}
                    disabled={!!disabledReason}
                    title={disabledReason}
                >
                    {label}
                </button>
            </div>

            <Modal
                opened={confirmOpened}
                onClose={close}
                title={label}
                footer={
                    <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg">
                        <button
                            type="button"
                            className="fr-btn"
                            onClick={() => mutation.mutate()}
                            disabled={deploying}
                            aria-busy={deploying || undefined}
                        >
                            {deploying ? 'Déploiement…' : 'Confirmer le déploiement'}
                        </button>
                        <button type="button" className="fr-btn fr-btn--secondary" onClick={close} disabled={deploying}>
                            Annuler
                        </button>
                    </div>
                }
            >
                <div className={classes['modal-body']}>
                    <p>
                        Sélectionnez les batches et zones à enjeux à déployer pour {targetName ?? 'cette collectivité'}{' '}
                        :
                    </p>

                    {batches.length ? (
                        <div>
                            <CheckboxGroup
                                legend={`Batches (${selectedBatchIds.length}/${batches.length})`}
                                size="sm"
                                value={selectedBatchIds}
                                options={batches.map((batch) => ({
                                    value: String(batch.id),
                                    label: batch.name ?? `Batch ${batch.id}`,
                                }))}
                                onChange={setSelectedBatchIds}
                            />
                            {batches.length > 1 ? (
                                <SelectAllButton
                                    allIds={allBatchIds}
                                    selectedIds={selectedBatchIds}
                                    onChange={setSelectedBatchIds}
                                />
                            ) : null}
                        </div>
                    ) : (
                        <p className={clsx('fr-text--sm', classes.muted)}>Aucun batch à déployer.</p>
                    )}

                    {zaeLayers.length ? (
                        <>
                            <div>
                                <CheckboxGroup
                                    legend={`Zones à enjeux (${selectedZaeIds.length}/${zaeLayers.length})`}
                                    size="sm"
                                    value={selectedZaeIds}
                                    options={zaeLayers.map((zae) => ({
                                        value: String(zae.id),
                                        label: zae.name ?? `Zone à enjeux ${zae.id}`,
                                        // a deployed layer needs the override below to be redeployed — say so
                                        // before they confirm
                                        hint:
                                            zae.deployStatus === 'DEPLOYED'
                                                ? 'Déjà déployée : nécessite l’écrasement'
                                                : undefined,
                                    }))}
                                    onChange={setSelectedZaeIds}
                                />
                                {zaeLayers.length > 1 ? (
                                    <SelectAllButton
                                        allIds={allZaeIds}
                                        selectedIds={selectedZaeIds}
                                        onChange={setSelectedZaeIds}
                                    />
                                ) : null}
                            </div>

                            <Checkbox
                                label="Écraser les zones personnalisées existantes"
                                hint={OVERRIDE_DESCRIPTION}
                                checked={overrideCustomZones}
                                onChange={setOverrideCustomZones}
                            />
                        </>
                    ) : null}

                    <p className={clsx('fr-text--xs fr-mb-0', classes.muted)}>
                        Crée un fond de carte par batch sélectionné et le groupe « Cabanisation », puis met en file les
                        imports (zones à enjeux sélectionnées, tuiles, parcelles, détections, rapport de superpositions,
                        Sitadel).
                    </p>
                </div>
            </Modal>
        </>
    );
};

export default Component;
