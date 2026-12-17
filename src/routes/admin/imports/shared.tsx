import React, { useState } from 'react';

import Alert from '@/components/dsfr/Alert';
import Checkbox from '@/components/dsfr/Checkbox';
import Input from '@/components/dsfr/Input';
import Modal from '@/components/dsfr/Modal';
import NumberInput from '@/components/dsfr/NumberInput';
import { notify } from '@/components/dsfr/Toaster/notify';
import { DataDeploymentItemRunResult, DataDeploymentPlanStatus } from '@/models/data-deployment';
import api, { ApiError } from '@/utils/api';
import { useDisclosure } from '@mantine/hooks';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import GeozoneSelect from './GeozoneSelect';
import classes from './index.module.scss';
import { invalidateDeploymentLists } from './utils';

const DEPLOYMENT_STATUS: Record<DataDeploymentPlanStatus, { label: string; className: string }> = {
    NOT_DEPLOYED: { label: 'Non déployé', className: 'fr-badge--error' },
    DEPLOYMENT_RUNNING: { label: 'Déploiement en cours', className: 'fr-badge--info' },
    DEPLOYED: { label: 'Déployé', className: 'fr-badge--success' },
    PARTIALLY_DEPLOYED: { label: 'Partiellement déployé', className: 'fr-badge--warning' },
    NO_BATCH: { label: 'Aucun batch', className: 'fr-badge--no-icon' },
};

export const DeployStatusBadge: React.FC<{ status: DataDeploymentPlanStatus }> = ({ status }) => (
    <p className={clsx('fr-badge fr-badge--sm', DEPLOYMENT_STATUS[status].className)}>
        {DEPLOYMENT_STATUS[status].label}
    </p>
);

// The `q` of the listings. `matches` lists what the API searches, shown under the label.
export const SearchInput: React.FC<{
    value: string;
    onChange: (value: string) => void;
    label: string;
    matches: string[];
}> = ({ value, onChange, label, matches }) => (
    <Input
        label={label}
        hint={`Recherche sur : ${matches.join(', ')}.`}
        type="search"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
    />
);

// The chevron of an expandable row: the row itself takes the click (DataTable), the button carries the
// keyboard focus and the label.
export const RowToggle: React.FC<{ label: string }> = ({ label }) => (
    <div className={classes['row-actions']}>
        <button
            type="button"
            className={clsx('fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-down-s-line', classes.toggle)}
            title={label}
        >
            {label}
        </button>
    </div>
);

// the API's bounds for the imagery year of a batch
const IMAGERY_YEAR_MIN = 1900;
const IMAGERY_YEAR_MAX = 2100;

const isImageryYear = (value: number | string): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= IMAGERY_YEAR_MIN && value <= IMAGERY_YEAR_MAX;

// label completes "Cette action va, pour {label} :"
const ITEM_KIND = {
    batch: {
        label: (name: string) => `le batch « ${name} »`,
        steps: [
            'créer le fond de carte',
            'mettre en file les imports (tuiles, détections, rapport de superpositions, Sitadel)',
        ],
        // batches don't touch custom zones, so no override to offer
        overrideLabel: null,
        // the imagery year dates and names the batch's fond de carte
        withYear: true,
    },
    zae: {
        label: (name: string) => `la zone à enjeux « ${name} »`,
        steps: ['importer la zone à enjeux comme zone personnalisée', 'recalculer le rapport de superpositions'],
        overrideLabel: 'Écraser la zone personnalisée existante',
        withYear: false,
    },
};

export const OVERRIDE_DESCRIPTION =
    'La zone personnalisée déjà déployée pour ce département et cette catégorie est mise à jour ' +
    '(géométrie, nom) au lieu de faire échouer l’import. Elle conserve ses groupes utilisateurs, ' +
    'et ses détections associées sont recalculées.';

// Deploy a single item (one batch / one zae layer) onto an already-deployed geozone.
export const ItemDeployButton: React.FC<{
    endpoint: string | null; // null when the item has no geozone to deploy onto
    kind: keyof typeof ITEM_KIND;
    name: string | null;
    deployable: boolean; // an item whose deployment is already running can't be re-launched
    // an already-deployed item can only be redeployed by overriding what it produced;
    // without it the import skips the source row and does nothing
    alreadyDeployed?: boolean;
    // deploys onto a collectivity picked in the modal (sent as geozoneUuid): the only way
    // without endpoint, else a less visible button overriding the item's geozone
    pickGeozoneEndpoint?: string;
    geozoneName?: string | null;
    // batches: the imagery year of the run, prefilled in the modal where it can be changed
    year?: number | null;
}> = ({ endpoint, kind, name, deployable, alreadyDeployed = false, pickGeozoneEndpoint, geozoneName, year = null }) => {
    const queryClient = useQueryClient();
    const [confirmOpened, { open, close }] = useDisclosure(false);
    const { overrideLabel, withYear } = ITEM_KIND[kind];
    const [override, setOverride] = useState(alreadyDeployed);
    const [pickingGeozone, setPickingGeozone] = useState(false);
    const [geozoneUuid, setGeozoneUuid] = useState<string | null>(null);
    const [imageryYear, setImageryYear] = useState<number | string>(year ?? '');

    // reset from the current row state on every open, so a cancelled modal doesn't
    // carry a stale choice into the next one
    const openModal = (pickGeozone: boolean) => {
        setOverride(alreadyDeployed);
        setPickingGeozone(pickGeozone);
        setGeozoneUuid(null);
        setImageryYear(year ?? '');
        open();
    };

    const mutation = useMutation<DataDeploymentItemRunResult, ApiError<{ detail?: string }>, void>({
        mutationFn: () => {
            const yearBody = withYear ? { year: imageryYear } : {};
            if (pickingGeozone && pickGeozoneEndpoint) {
                return api<DataDeploymentItemRunResult>(pickGeozoneEndpoint, {
                    method: 'POST',
                    body: { geozoneUuid, ...yearBody },
                });
            }

            return endpoint
                ? api<DataDeploymentItemRunResult>(endpoint, {
                      method: 'POST',
                      body: overrideLabel ? { overrideCustomZones: override } : yearBody,
                  })
                : Promise.reject(new Error('Aucune collectivité rattachée'));
        },
        onSuccess: (result) => {
            close();
            notify({
                type: 'success',
                title: 'Déploiement lancé',
                message: `${result.queuedCommands.length} commande(s) en file d'attente.`,
            });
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
    // once launched this session, keep it disabled (status flips later, behind the queue)
    const disabled = mutation.isSuccess || !deployable || (!endpoint && !pickGeozoneEndpoint);
    const yearMissing = withYear && !isImageryYear(imageryYear);
    // redeploying an already-deployed item without overriding is a guaranteed no-op
    const confirmDisabled =
        (alreadyDeployed && !!overrideLabel && !override) || (pickingGeozone && !geozoneUuid) || yearMissing;
    const confirmDisabledReason =
        pickingGeozone && !geozoneUuid
            ? 'Choisissez une collectivité'
            : yearMissing
              ? `Renseignez une année entre ${IMAGERY_YEAR_MIN} et ${IMAGERY_YEAR_MAX}`
              : confirmDisabled
                ? 'Activez l’écrasement pour redéployer cet élément'
                : undefined;

    return (
        <>
            <button
                type="button"
                className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-send-plane-line"
                onClick={() => openModal(!endpoint)}
                disabled={disabled}
                title={!endpoint && !pickGeozoneEndpoint ? 'Aucune collectivité rattachée' : undefined}
            >
                {alreadyDeployed && overrideLabel ? 'Redéployer' : 'Déployer'}
            </button>
            {endpoint && pickGeozoneEndpoint ? (
                <button
                    type="button"
                    className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline"
                    onClick={() => openModal(true)}
                    disabled={disabled}
                    title="Déployer sur une autre collectivité"
                >
                    Autre collectivité
                </button>
            ) : null}

            <Modal
                opened={confirmOpened}
                onClose={close}
                title="Déployer"
                footer={
                    <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg">
                        <button
                            type="button"
                            className="fr-btn"
                            onClick={() => mutation.mutate()}
                            disabled={confirmDisabled || deploying}
                            aria-busy={deploying || undefined}
                            title={confirmDisabledReason}
                        >
                            {deploying ? 'Déploiement…' : 'Confirmer'}
                        </button>
                        <button type="button" className="fr-btn fr-btn--secondary" onClick={close} disabled={deploying}>
                            Annuler
                        </button>
                    </div>
                }
            >
                <div className={classes['modal-body']}>
                    <div>
                        <p className="fr-mb-0">Cette action va, pour {ITEM_KIND[kind].label(name ?? '—')} :</p>
                        <ul>
                            {ITEM_KIND[kind].steps.map((step) => (
                                <li key={step}>{step}</li>
                            ))}
                        </ul>
                    </div>

                    {pickingGeozone ? (
                        <div>
                            <GeozoneSelect
                                label="Collectivité"
                                description={geozoneName ? `Au lieu de « ${geozoneName} »` : undefined}
                                value={geozoneUuid}
                                onChange={setGeozoneUuid}
                            />
                            <p className={clsx('fr-text--xs fr-mb-0', classes.muted)}>
                                Seul cet élément est importé : la collectivité doit déjà être déployée (groupe
                                utilisateur, parcelles, zones à enjeux).
                            </p>
                        </div>
                    ) : null}

                    {withYear ? (
                        <NumberInput
                            label="Année de prise de vue"
                            hint={`${
                                year === null
                                    ? 'Aucune n’est connue pour ce batch : à renseigner.'
                                    : `Celle du run du batch : ${year}.`
                            } Elle date et nomme le fond de carte.`}
                            placeholder={`ex. ${new Date().getFullYear() - 1}`}
                            value={imageryYear}
                            onChange={setImageryYear}
                            min={IMAGERY_YEAR_MIN}
                            max={IMAGERY_YEAR_MAX}
                            allowDecimal={false}
                            withAsterisk
                            error={
                                imageryYear !== '' && yearMissing
                                    ? `Une année entre ${IMAGERY_YEAR_MIN} et ${IMAGERY_YEAR_MAX}`
                                    : undefined
                            }
                        />
                    ) : null}

                    {overrideLabel ? (
                        <>
                            {alreadyDeployed ? (
                                <Alert type="warning" small>
                                    Cet élément est déjà déployé : sans écrasement, l’import ne le redéploiera pas (la
                                    ligne source est ignorée, ou l’import échoue sur la zone existante).
                                </Alert>
                            ) : null}
                            <Checkbox
                                label={overrideLabel}
                                hint={OVERRIDE_DESCRIPTION}
                                checked={override}
                                onChange={setOverride}
                            />
                        </>
                    ) : null}
                </div>
            </Modal>
        </>
    );
};
