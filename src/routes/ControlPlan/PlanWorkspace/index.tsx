import React, { useEffect, useState } from 'react';

import { controlPlanParcelEndpoints } from '@/api/endpoints';
import Stepper from '@/components/dsfr/Stepper';
import Tabs, { TabsItem } from '@/components/dsfr/Tabs';
import {
    ControlPlan,
    ControlPlanParcel,
    ControlPlanParcelExclusion,
    ControlPlanParcelObject,
    ControlPlanSort,
    controlPlanSorts,
    ControlPlanValidationReport,
    ControlPlanWave,
} from '@/models/control-plan';
import { Paginated } from '@/models/data';
import { CriteriaSummary as CriteriaSummaryData } from '@/routes/ControlPlan/criteria';
import ErrorAlert from '@/routes/ControlPlan/ErrorAlert';
import InfoTooltip from '@/routes/ControlPlan/InfoTooltip';
import { useWorkspaceLayout } from '@/routes/ControlPlan/layout-context';
import CriteriaSummary from '@/routes/ControlPlan/PlanWorkspace/CriteriaSummary';
import ObjectSheet from '@/routes/ControlPlan/PlanWorkspace/ObjectSheet';
import ParcelCard from '@/routes/ControlPlan/PlanWorkspace/ParcelCard';
import { getParcelName, getToVerifyCount, ParcelCardSection } from '@/routes/ControlPlan/PlanWorkspace/parcels';
import PlanMap from '@/routes/ControlPlan/PlanWorkspace/PlanMap';
import {
    formatCount,
    invalidateControlPlanQueries,
    PRESCRIPTION_ESTIMATE_TEXT,
    SORT_LABELS,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import ValidateModal from '@/routes/ControlPlan/ValidateModal';
import { useMap } from '@/store/slices/map';
import api, { ApiError } from '@/utils/api';
import { formatBigInt } from '@/utils/format';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';

const PAGE_SIZE = 100;

type ParcelAction = 'exclude' | 'include' | 'restore';

interface Sheet {
    parcelUuid: string;
    objectUuid: string;
    objects: ControlPlanParcelObject[];
}

const useSectionParcels = (controlPlanUuid: string, section: ParcelCardSection, limit: number, enabled = true) =>
    useQuery({
        queryKey: [controlPlanParcelEndpoints.list, controlPlanUuid, section, limit],
        queryFn: ({ signal }) =>
            api<Paginated<ControlPlanParcel>>(controlPlanParcelEndpoints.list, {
                params: { controlPlanUuid, section, limit, offset: 0 },
                signal,
            }),
        placeholderData: keepPreviousData,
        enabled,
    });

interface ComponentProps {
    plan: ControlPlan;
    wave: ControlPlanWave;
    // the titles of the wave's steps: this one is the last
    steps: string[];
    // what the plan was built on; absent while the options load
    criteria?: CriteriaSummaryData;
    sortPending: boolean;
    sortError: ApiError | null;
    onSortChange: (sort: ControlPlanSort) => void;
    onEditCriteria: () => void;
    // a wave after the first: it can be dropped, the follow-up is still there
    onAbandon?: () => void;
    // the first wave: the plan itself can be deleted
    onDeletePlan?: () => void;
    // a wave after the first: back to the follow-up, the draft kept
    onBack?: () => void;
    focusOnMount: boolean;
    onValidated: (report: ControlPlanValidationReport) => void;
}

const Component: React.FC<ComponentProps> = ({
    plan,
    wave,
    steps,
    criteria,
    sortPending,
    sortError,
    onSortChange,
    onEditCriteria,
    onAbandon,
    onDeletePlan,
    onBack,
    focusOnMount,
    onValidated,
}: ComponentProps) => {
    useWorkspaceLayout();
    const queryClient = useQueryClient();
    const { eventEmitter } = useMap();
    const [tab, setTab] = useState<ParcelCardSection>('PROPOSED');
    const [limits, setLimits] = useState<Record<ParcelCardSection, number>>({
        PROPOSED: Math.max(PAGE_SIZE, wave.parcelsCount + wave.proposal.addedCount),
        WAITING: PAGE_SIZE,
        EXCLUDED: PAGE_SIZE,
    });
    const [selectedUuid, setSelectedUuid] = useState<string>();
    const [focus, setFocus] = useState<{ parcelUuid: string; nonce: number }>();
    const [sheet, setSheet] = useState<Sheet>();
    // said where the card was, with the way back
    const [lastExclusion, setLastExclusion] = useState<{ exclusion: ControlPlanParcelExclusion; index: number }>();
    const [validateOpened, setValidateOpened] = useState(false);
    // the actions are shared by the cards: their variables only know the last one sent
    const [pendingUuids, setPendingUuids] = useState<Set<string>>(new Set());
    const { proposal } = wave;
    const sort = wave.criteria.sort;
    const firstWave = wave.number === 1;
    const title = steps[steps.length - 1];

    const proposed = useSectionParcels(plan.uuid, 'PROPOSED', limits.PROPOSED);
    const other = useSectionParcels(plan.uuid, tab, limits[tab], tab !== 'PROPOSED');
    const sectionQuery = tab === 'PROPOSED' ? proposed : other;

    // a status set in the sheet: the cards, the map and the plan's counts show the objects as they are now
    useEffect(() => {
        const refresh = () => invalidateControlPlanQueries(queryClient);
        eventEmitter.on('UPDATE_DETECTIONS', refresh);
        return () => {
            eventEmitter.off('UPDATE_DETECTIONS', refresh);
        };
    }, [eventEmitter, queryClient]);

    // a parcel left without any object to treat drops out of the list, but not under the agent's eyes
    const proposedParcels = (proposed.data?.results ?? []).filter(
        (parcel) => parcel.objects.length || parcel.uuid === sheet?.parcelUuid,
    );
    const listedParcels =
        tab === 'PROPOSED'
            ? proposedParcels
            : (other.data?.results ?? []).filter((parcel) => tab !== 'WAITING' || parcel.objects.length);

    const scrollToCard = (parcelUuid: string) =>
        window.setTimeout(
            () => document.getElementById(`plan-parcel-${parcelUuid}`)?.scrollIntoView({ block: 'nearest' }),
            0,
        );

    const openSheet = (parcel: ControlPlanParcel, objectUuid?: string) => {
        const first =
            objectUuid ??
            parcel.objects.find(({ validationStatus }) => validationStatus === 'DETECTED_NOT_VERIFIED')?.uuid;
        if (!first) {
            return;
        }
        setSelectedUuid(parcel.uuid);
        setSheet({ parcelUuid: parcel.uuid, objectUuid: first, objects: parcel.objects });
        // under the sheet, the map goes to the parcel: « Retour à la carte » shows what was just verified
        setFocus({ parcelUuid: parcel.uuid, nonce: Date.now() });
        scrollToCard(parcel.uuid);
    };

    const locate = (parcel: ControlPlanParcel) => {
        setSheet(undefined);
        setSelectedUuid(parcel.uuid);
        setFocus({ parcelUuid: parcel.uuid, nonce: Date.now() });
    };

    const closeSheet = () => {
        setSheet(undefined);
        setSelectedUuid(undefined);
    };

    const mutation = useMutation<
        ControlPlanParcelExclusion | void,
        ApiError,
        { parcel: ControlPlanParcel; action: ParcelAction; position: number }
    >({
        mutationFn: ({ parcel, action }) =>
            api<ControlPlanParcelExclusion | void>(controlPlanParcelEndpoints[action](parcel.uuid), { method: 'POST' }),
        onMutate: ({ parcel }) => setPendingUuids((previous) => new Set(previous).add(parcel.uuid)),
        onSettled: (_, __, { parcel }) =>
            setPendingUuids((previous) => {
                const next = new Set(previous);
                next.delete(parcel.uuid);
                return next;
            }),
        onSuccess: (result, { parcel, action, position }) => {
            if (action === 'exclude') {
                trackControlPlanEvent('Parcelle écartée', tab, position);
                setLastExclusion({ exclusion: result as ControlPlanParcelExclusion, index: position - 1 });
                if (sheet?.parcelUuid === parcel.uuid) {
                    closeSheet();
                }
                if (selectedUuid === parcel.uuid) {
                    setSelectedUuid(undefined);
                }
            } else {
                trackControlPlanEvent(action === 'include' ? 'Parcelle ajoutée' : 'Parcelle réintégrée', tab, position);
            }
            invalidateControlPlanQueries(queryClient);
        },
        onError: (error, { action }) =>
            trackControlPlanError(action === 'exclude' ? 'Écartement' : 'Ajout ou réintégration', error),
    });

    const undoMutation = useMutation<void, ApiError, ControlPlanParcelExclusion>({
        mutationFn: (exclusion) => api(controlPlanParcelEndpoints.restore(exclusion.uuid), { method: 'POST' }),
        onSuccess: () => {
            trackControlPlanEvent('Écartement annulé');
            setLastExclusion(undefined);
            invalidateControlPlanQueries(queryClient);
        },
        onError: (error) => trackControlPlanError('Annulation d’un écartement', error),
    });

    const sheetParcel = sheet && proposedParcels.find(({ uuid }) => uuid === sheet.parcelUuid);
    const sheetIndex = sheet ? proposedParcels.findIndex(({ uuid }) => uuid === sheet.parcelUuid) : -1;
    const nextParcel = proposedParcels.slice(sheetIndex + 1).find((parcel) => getToVerifyCount(parcel) > 0);

    const total = sectionQuery.data?.count ?? 0;
    const loaded = sectionQuery.data?.results.length ?? 0;
    const belowCount = tab === 'PROPOSED' && !proposal.waitingCount && proposal.proposedCount < wave.parcelsCount;
    const tabs: TabsItem<ParcelCardSection>[] = [
        { value: 'PROPOSED', label: `Proposées (${formatBigInt(proposal.proposedCount)})` },
        { value: 'WAITING', label: `Liste d’attente (${formatBigInt(proposal.waitingCount)})`, shortLabel: 'Attente' },
        { value: 'EXCLUDED', label: `Écartées (${formatBigInt(proposal.excludedCount)})` },
    ];

    // the card just excluded leaves a notice in its place
    const undoIndex =
        tab === 'PROPOSED' && lastExclusion ? Math.min(lastExclusion.index, listedParcels.length) : undefined;
    const undoNotice = lastExclusion ? (
        <li className={classes.undo}>
            <div className="fr-alert fr-alert--info fr-alert--sm" role="status">
                <p>
                    Parcelle {getParcelName(lastExclusion.exclusion)} écartée.
                    {lastExclusion.exclusion.replacement
                        ? ` La parcelle ${getParcelName(lastExclusion.exclusion.replacement)}, première de la liste d’attente, prend sa place en bas de liste.`
                        : ''}{' '}
                    <button
                        type="button"
                        className="fr-link fr-link--sm"
                        disabled={undoMutation.isPending}
                        onClick={() => undoMutation.mutate(lastExclusion.exclusion)}
                    >
                        Annuler
                    </button>
                </p>
            </div>
        </li>
    ) : null;

    const renderList = () => {
        if (sectionQuery.isLoading) {
            return <p className={classes.state}>Chargement des parcelles…</p>;
        }
        if (sectionQuery.error) {
            return <ErrorAlert error={sectionQuery.error} fallback="La liste des parcelles n’a pas pu être chargée." />;
        }
        if (!listedParcels.length) {
            if (tab === 'PROPOSED') {
                return (
                    <div className={classes.state}>
                        {undoNotice ? (
                            <ul className={clsx(classes.cards, classes['undo-only'])}>{undoNotice}</ul>
                        ) : null}
                        <p>Aucune parcelle ne répond à vos critères : élargissez-les pour trouver des parcelles.</p>
                        <button type="button" className="fr-btn fr-btn--sm" onClick={onEditCriteria}>
                            Modifier les critères
                        </button>
                    </div>
                );
            }
            return (
                <p className={classes.state}>
                    {tab === 'WAITING' ? 'La liste d’attente est vide.' : 'Aucune parcelle écartée.'}
                </p>
            );
        }

        return (
            <>
                <ol className={classes.cards} aria-label={tabs.find(({ value }) => value === tab)?.label}>
                    {listedParcels.map((parcel, index) => (
                        <React.Fragment key={parcel.uuid}>
                            {index === undoIndex ? undoNotice : null}
                            <ParcelCard
                                parcel={parcel}
                                // the waiting list goes on after the proposed parcels
                                position={
                                    tab === 'EXCLUDED'
                                        ? undefined
                                        : index + 1 + (tab === 'WAITING' ? proposal.proposedCount : 0)
                                }
                                section={tab}
                                highlighted={parcel.uuid === selectedUuid}
                                pending={pendingUuids.has(parcel.uuid) || sortPending}
                                canEdit={plan.canEdit}
                                onLocate={() => {
                                    trackControlPlanEvent('Parcelle localisée', undefined, index + 1);
                                    locate(parcel);
                                }}
                                onVerify={() => {
                                    trackControlPlanEvent('Vérification ouverte', undefined, index + 1);
                                    openSheet(parcel);
                                }}
                                onExclude={() => mutation.mutate({ parcel, action: 'exclude', position: index + 1 })}
                                onInclude={() => mutation.mutate({ parcel, action: 'include', position: index + 1 })}
                                onRestore={() => mutation.mutate({ parcel, action: 'restore', position: index + 1 })}
                            />
                        </React.Fragment>
                    ))}
                    {undoIndex === listedParcels.length ? undoNotice : null}
                </ol>
                {loaded < total ? (
                    <button
                        type="button"
                        className={clsx('fr-btn fr-btn--sm fr-btn--tertiary', classes.more)}
                        disabled={sectionQuery.isFetching}
                        onClick={() => setLimits((previous) => ({ ...previous, [tab]: previous[tab] + PAGE_SIZE }))}
                    >
                        Afficher{' '}
                        {formatCount(Math.min(PAGE_SIZE, total - loaded), 'parcelle suivante', 'parcelles suivantes')}
                    </button>
                ) : null}
            </>
        );
    };

    return (
        <section className={classes.container} aria-label={title}>
            <div className={classes.main}>
                {onBack ? (
                    <button
                        type="button"
                        className={clsx(
                            'fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-line fr-btn--icon-left',
                            classes.back,
                        )}
                        onClick={onBack}
                    >
                        Retour au suivi du plan
                    </button>
                ) : null}
                <Stepper
                    steps={steps}
                    currentStep={steps.length}
                    titleAs="h2"
                    statePrefix={wave.number > 1 ? `Vague ${wave.number}` : undefined}
                    focusOnMount={focusOnMount}
                    className={classes.stepper}
                />
                <div className={classes.head}>
                    {criteria ? (
                        <CriteriaSummary
                            summary={criteria}
                            parcelsCount={wave.parcelsCount}
                            className={classes.criteria}
                        />
                    ) : null}
                    <div className={classes['head-actions']}>
                        <button
                            type="button"
                            className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-edit-line"
                            onClick={onEditCriteria}
                        >
                            Modifier les critères
                        </button>
                        {plan.canEdit && (onAbandon || onDeletePlan) ? (
                            <button
                                type="button"
                                className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-delete-line"
                                onClick={onAbandon ?? onDeletePlan}
                            >
                                {onAbandon ? 'Abandonner la vague' : 'Supprimer le plan'}
                            </button>
                        ) : null}
                    </div>
                </div>

                <Tabs
                    label={firstWave ? 'Parcelles du plan' : `Parcelles de la vague ${wave.number}`}
                    tabs={tabs}
                    value={tab}
                    onChange={(value) => {
                        trackControlPlanEvent('Onglet affiché', value);
                        setTab(value);
                    }}
                >
                    <div className={classes.panel}>
                        {tab === 'PROPOSED' ? (
                            <div className={classes.sort}>
                                <span id={`plan-sort-${wave.uuid}`} className={classes.mention}>
                                    Trier par
                                </span>
                                <ul className="fr-tags-group" aria-labelledby={`plan-sort-${wave.uuid}`}>
                                    {controlPlanSorts.map((value) => (
                                        <li key={value}>
                                            <button
                                                type="button"
                                                className="fr-tag"
                                                aria-pressed={sort === value}
                                                disabled={sortPending}
                                                onClick={() => {
                                                    if (sort !== value) {
                                                        trackControlPlanEvent('Tri modifié', value);
                                                        // the order it speaks of is about to change
                                                        setLastExclusion(undefined);
                                                        onSortChange(value);
                                                    }
                                                }}
                                            >
                                                {SORT_LABELS[value]}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                                {sort === 'PRESCRIPTION_SOON' ? (
                                    <InfoTooltip
                                        label="Définition : Bientôt prescrites"
                                        trackingName="Prescription estimée"
                                    >
                                        {PRESCRIPTION_ESTIMATE_TEXT}
                                    </InfoTooltip>
                                ) : null}
                            </div>
                        ) : null}

                        {/* an action deep in the list fails: said where the agent is, not above the first card */}
                        {sortError || mutation.isError ? (
                            <div className={classes.notices}>
                                {sortError ? (
                                    <ErrorAlert
                                        error={sortError}
                                        fallback="Le tri n’a pas pu être appliqué, veuillez réessayer."
                                    />
                                ) : null}
                                {mutation.isError ? (
                                    <ErrorAlert error={mutation.error} fallback="La parcelle n’a pas été modifiée." />
                                ) : null}
                            </div>
                        ) : null}
                        {belowCount ? (
                            <p className={classes.mention}>
                                La liste d’attente est vide : {firstWave ? 'le plan' : 'la vague'} compte{' '}
                                {formatCount(proposal.proposedCount, 'parcelle')} au lieu de{' '}
                                {formatBigInt(wave.parcelsCount)}.
                            </p>
                        ) : null}

                        <div className={classes.scroll} aria-busy={sortPending || sectionQuery.isFetching}>
                            {sortPending ? (
                                <p className={clsx('fr-alert fr-alert--info fr-alert--sm', classes.pending)}>
                                    Nouveau calcul selon ce tri…
                                </p>
                            ) : null}
                            {renderList()}
                        </div>
                    </div>
                </Tabs>

                {/* as the criteria step: what the button acts on beside it, in view while the list scrolls */}
                {plan.canEdit ? (
                    <div className={classes.bar}>
                        <div className={classes['bar-text']}>
                            <p>
                                <b>{formatCount(proposal.proposedCount, 'parcelle')}</b> et{' '}
                                <b>{formatCount(proposal.objectsCount, 'objet')}</b>{' '}
                                {firstWave ? 'dans votre plan' : 'à ajouter au plan'}
                            </p>
                            {proposal.unverifiedObjectsCount ? (
                                <p className={classes.mention}>
                                    {formatCount(
                                        proposal.unverifiedObjectsCount,
                                        'objet reste à vérifier',
                                        'objets restent à vérifier',
                                    )}
                                </p>
                            ) : null}
                        </div>
                        <button
                            type="button"
                            className="fr-btn"
                            disabled={!proposal.proposedCount || sortPending}
                            onClick={() => {
                                trackControlPlanEvent('Validation ouverte', undefined, proposal.proposedCount);
                                setValidateOpened(true);
                            }}
                        >
                            {firstWave ? 'Valider le plan' : 'Ajouter au plan'}
                        </button>
                    </div>
                ) : null}
            </div>

            <div className={classes.side}>
                {/* the map stays mounted under the sheet: it keeps its view, and is not loaded again */}
                <div className={clsx(classes.layer, sheet && classes.covered)}>
                    <PlanMap
                        parcels={proposedParcels}
                        highlightedUuid={selectedUuid}
                        focus={focus}
                        onParcelClick={(parcel) => {
                            locate(parcel);
                            scrollToCard(parcel.uuid);
                        }}
                        onObjectClick={(parcel, objectUuid) => openSheet(parcel, objectUuid)}
                    />
                </div>
                {sheet ? (
                    <div className={classes.layer}>
                        <ObjectSheet
                            objects={sheet.objects}
                            parcel={sheetParcel}
                            objectUuid={sheet.objectUuid}
                            nextParcel={nextParcel}
                            onOpenObject={(objectUuid) => setSheet({ ...sheet, objectUuid })}
                            onOpenParcel={(parcel) => openSheet(parcel)}
                            onClose={closeSheet}
                        />
                    </div>
                ) : null}
            </div>

            <ValidateModal
                opened={validateOpened}
                wave={wave}
                onClose={() => setValidateOpened(false)}
                onValidated={(report) => {
                    setValidateOpened(false);
                    onValidated(report);
                }}
            />
        </section>
    );
};

export default Component;
