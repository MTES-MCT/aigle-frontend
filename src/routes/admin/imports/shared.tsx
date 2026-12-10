import React, { useState } from 'react';

import { DataDeploymentItemRunResult, DataDeploymentPlanStatus } from '@/models/data-deployment';
import api, { ApiError } from '@/utils/api';
import {
    Alert,
    Badge,
    Button,
    Checkbox,
    Group,
    Input,
    List,
    Modal,
    NumberInput,
    Stack,
    Text,
    Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconInfoCircle, IconRocket, IconSearch } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import GeozoneSelect from './GeozoneSelect';
import { invalidateDeploymentLists } from './utils';

const DEPLOYMENT_STATUS: Record<DataDeploymentPlanStatus, { label: string; color: string }> = {
    NOT_DEPLOYED: { label: 'Non déployé', color: 'red' },
    DEPLOYMENT_RUNNING: { label: 'Déploiement en cours', color: 'orange' },
    DEPLOYED: { label: 'Déployé', color: 'green' },
    PARTIALLY_DEPLOYED: { label: 'Partiellement déployé', color: 'yellow' },
    NO_BATCH: { label: 'Aucun batch', color: 'gray' },
};

// the nested tables have a fixed layout, which would give an id column an even share of the width
export const ID_COLUMN_WIDTH = 80;

export const DeployStatusBadge: React.FC<{ status: DataDeploymentPlanStatus }> = ({ status }) => (
    <Badge color={DEPLOYMENT_STATUS[status].color}>{DEPLOYMENT_STATUS[status].label}</Badge>
);

// The `q` of the listings. `matches` lists what the API searches, shown in the tooltip.
export const SearchInput: React.FC<{
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    matches: string[];
}> = ({ value, onChange, placeholder, matches }) => (
    <Input
        placeholder={placeholder}
        leftSection={<IconSearch size={16} />}
        rightSectionPointerEvents="all"
        rightSection={
            <Tooltip
                multiline
                w={280}
                withArrow
                label={
                    <>
                        Recherche sur :
                        <List size="xs" c="inherit">
                            {matches.map((match) => (
                                <List.Item key={match}>{match}</List.Item>
                            ))}
                        </List>
                    </>
                }
            >
                <IconInfoCircle size={16} aria-label="Champs recherchés" />
            </Tooltip>
        }
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
    />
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
            notifications.show({
                title: 'Déploiement lancé',
                message: `${result.queuedCommands.length} commande(s) en file d'attente.`,
                color: 'green',
            });
            invalidateDeploymentLists(queryClient);
        },
        onError: (error) => {
            notifications.show({
                title: 'Erreur lors du déploiement',
                message: error.body?.detail ?? error.message,
                color: 'red',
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

    return (
        <>
            <Button
                size="compact-sm"
                variant="light"
                leftSection={<IconRocket size={14} />}
                onClick={() => openModal(!endpoint)}
                disabled={disabled}
                title={!endpoint && !pickGeozoneEndpoint ? 'Aucune collectivité rattachée' : undefined}
            >
                {alreadyDeployed && overrideLabel ? 'Redéployer' : 'Déployer'}
            </Button>
            {endpoint && pickGeozoneEndpoint ? (
                <Button
                    size="compact-sm"
                    variant="subtle"
                    color="gray"
                    onClick={() => openModal(true)}
                    disabled={disabled}
                    title="Déployer sur une autre collectivité"
                >
                    Autre collectivité
                </Button>
            ) : null}

            <Modal opened={confirmOpened} onClose={close} title="Déployer" centered>
                <Stack>
                    <Text size="sm">Cette action va, pour {ITEM_KIND[kind].label(name ?? '—')} :</Text>
                    <List size="sm">
                        {ITEM_KIND[kind].steps.map((step) => (
                            <List.Item key={step}>{step}</List.Item>
                        ))}
                    </List>

                    {pickingGeozone ? (
                        <>
                            <GeozoneSelect
                                label="Collectivité"
                                description={geozoneName ? `Au lieu de « ${geozoneName} »` : undefined}
                                value={geozoneUuid}
                                onChange={setGeozoneUuid}
                            />
                            <Text size="xs" c="dimmed">
                                Seul cet élément est importé : la collectivité doit déjà être déployée (groupe
                                utilisateur, parcelles, zones à enjeux).
                            </Text>
                        </>
                    ) : null}

                    {withYear ? (
                        <NumberInput
                            label="Année de prise de vue"
                            description={`${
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
                            allowNegative={false}
                            hideControls
                            required
                        />
                    ) : null}

                    {overrideLabel ? (
                        <>
                            {alreadyDeployed ? (
                                <Alert color="orange" variant="light">
                                    Cet élément est déjà déployé : sans écrasement, l’import ne le redéploiera pas (la
                                    ligne source est ignorée, ou l’import échoue sur la zone existante).
                                </Alert>
                            ) : null}
                            <Checkbox
                                label={overrideLabel}
                                description={OVERRIDE_DESCRIPTION}
                                checked={override}
                                onChange={(event) => setOverride(event.currentTarget.checked)}
                            />
                        </>
                    ) : null}

                    <Group justify="flex-end">
                        <Button variant="outline" onClick={close} disabled={deploying}>
                            Annuler
                        </Button>
                        <Button
                            onClick={() => mutation.mutate()}
                            loading={deploying}
                            disabled={confirmDisabled}
                            title={
                                pickingGeozone && !geozoneUuid
                                    ? 'Choisissez une collectivité'
                                    : yearMissing
                                      ? `Renseignez une année entre ${IMAGERY_YEAR_MIN} et ${IMAGERY_YEAR_MAX}`
                                      : confirmDisabled
                                        ? 'Activez l’écrasement pour redéployer cet élément'
                                        : undefined
                            }
                        >
                            Confirmer
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </>
    );
};
