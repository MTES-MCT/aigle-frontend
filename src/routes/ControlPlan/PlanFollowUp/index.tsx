import React, { useEffect, useRef, useState } from 'react';

import { controlPlanEndpoints, controlPlanParcelEndpoints } from '@/api/endpoints';
import { useHideSupportWidgets } from '@/hooks/useHideSupportWidgets';
import {
    ControlPlan,
    ControlPlanCriteriaOptions,
    ControlPlanFollowUpStatus,
    ControlPlanParcel,
    ControlPlanParcelObject,
    ControlPlanValidationReport,
} from '@/models/control-plan';
import { Paginated } from '@/models/data';
import ConfirmModal from '@/routes/ControlPlan/ConfirmModal';
import { getCriteriaSummary, getInitialCriteriaFormState } from '@/routes/ControlPlan/criteria';
import ErrorAlert from '@/routes/ControlPlan/ErrorAlert';
import { useWorkspaceLayout } from '@/routes/ControlPlan/layout-context';
import CriteriaSummary from '@/routes/ControlPlan/PlanWorkspace/CriteriaSummary';
import ObjectSheet from '@/routes/ControlPlan/PlanWorkspace/ObjectSheet';
import ParcelCard from '@/routes/ControlPlan/PlanWorkspace/ParcelCard';
import { getParcelName, getToControlCount, isToControl } from '@/routes/ControlPlan/PlanWorkspace/parcels';
import PlanMap from '@/routes/ControlPlan/PlanWorkspace/PlanMap';
import {
    CONTROL_PLAN_QUERY_KEY,
    focusParcelCard,
    formatCount,
    formatTimestampDay,
    invalidateControlPlanQueries,
    revealStackedSide,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import { useMap } from '@/store/slices/map';
import api, { ApiError } from '@/utils/api';
import { formatBigInt } from '@/utils/format';
import { scrollBelowHeader } from '@/utils/html';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
// the second step's workspace, read the same way: its columns, head, cards and bar
import workspaceClasses from '@/routes/ControlPlan/PlanWorkspace/index.module.scss';
import classes from './index.module.scss';

const PAGE_SIZE = 100;

type FollowUpFilter = ControlPlanFollowUpStatus | 'ALL';

const FILTER_LABELS: Record<FollowUpFilter, string> = {
    ALL: 'Toutes',
    TO_CONTROL: 'À contrôler',
    CONTROLLED: 'Contrôlées',
    RELEASED: 'Sorties du plan',
};

interface Sheet {
    parcelUuid: string;
    objectUuid: string;
    objects: ControlPlanParcelObject[];
}

interface ValidationReportProps {
    report: ControlPlanValidationReport;
    waveNumber: number;
    onDismiss: () => void;
}

// Shown in place of the stepper that was just validated: it takes the focus the stepper had.
const ValidationReport: React.FC<ValidationReportProps> = ({
    report,
    waveNumber,
    onDismiss,
}: ValidationReportProps) => {
    const titleRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        titleRef.current?.focus({ preventScroll: true });
        scrollBelowHeader(titleRef.current);
    }, []);

    return (
        <div className={clsx('fr-alert fr-alert--success', classes.alert)}>
            <h2 ref={titleRef} tabIndex={-1} className="fr-alert__title">
                {waveNumber > 1 ? `Vague ${waveNumber} ajoutée au plan` : 'Plan validé'}
            </h2>
            <p>
                {formatCount(report.plannedParcelsCount, 'parcelle ajoutée', 'parcelles ajoutées')} au plan,{' '}
                {formatCount(report.switchedObjectsCount, 'objet passé', 'objets passés')}{' '}
                «&nbsp;À&nbsp;contrôler&nbsp;».
            </p>
            {report.skippedParcels.length ? (
                <>
                    <p>
                        {formatCount(
                            report.skippedParcels.length,
                            'parcelle n’était plus éligible et a été laissée',
                            'parcelles n’étaient plus éligibles et ont été laissées',
                        )}{' '}
                        de côté&nbsp;:
                    </p>
                    <ul>
                        {report.skippedParcels.map(({ idParcellaire, communeName }) => (
                            <li key={idParcellaire}>
                                {idParcellaire}
                                {communeName ? ` (${communeName})` : ''}
                            </li>
                        ))}
                    </ul>
                </>
            ) : null}
            <button type="button" className="fr-btn--close fr-btn" title="Masquer le message" onClick={onDismiss}>
                Masquer le message
            </button>
        </div>
    );
};

interface ComponentProps {
    plan: ControlPlan;
    // back from the stepper: the title takes the focus it had
    focusOnMount?: boolean;
    validationReport?: ControlPlanValidationReport;
    validatedWaveNumber?: number;
    onDismissValidationReport: () => void;
    // opens the wave stepper on the draft in progress
    onResumeWave: () => void;
    onClosePlan: () => void;
    onBackToPlans: () => void;
}

/**
 * The validated plan, read as its second step was: the list of its parcels beside the map, the criteria above, the
 * sheet of an object in place of the map to record its control. Nothing to sort or exclude any more: a parcel only
 * leaves the plan.
 */
const Component: React.FC<ComponentProps> = ({
    plan,
    focusOnMount = false,
    validationReport,
    validatedWaveNumber = 1,
    onDismissValidationReport,
    onResumeWave,
    onClosePlan,
    onBackToPlans,
}: ComponentProps) => {
    useWorkspaceLayout('follow-up');
    // its buttons would sit on the map
    useHideSupportWidgets();
    const queryClient = useQueryClient();
    const { eventEmitter } = useMap();
    const titleRef = useRef<HTMLHeadingElement>(null);
    const sideRef = useRef<HTMLDivElement>(null);
    const [filter, setFilter] = useState<FollowUpFilter>('ALL');
    const [limit, setLimit] = useState(PAGE_SIZE);
    const [selectedUuid, setSelectedUuid] = useState<string>();
    const [focus, setFocus] = useState<{ parcelUuid: string; nonce: number }>();
    const [sheet, setSheet] = useState<Sheet>();
    const [parcelToRemove, setParcelToRemove] = useState<ControlPlanParcel>();
    const { counters, draftWave, canEdit, lastValidatedWave } = plan;

    useEffect(() => {
        if (focusOnMount && titleRef.current) {
            titleRef.current.focus({ preventScroll: true });
            scrollBelowHeader(titleRef.current);
        }
        // on mount only
    }, []);

    const { data: options } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'criteria-options', plan.userGroup.uuid],
        queryFn: ({ signal }) =>
            api<ControlPlanCriteriaOptions>(controlPlanEndpoints.criteriaOptions, {
                params: { userGroupUuid: plan.userGroup.uuid },
                signal,
            }),
    });
    // what the last wave was built on: the parcels added from an object's sheet answer none
    const criteria =
        options && lastValidatedWave
            ? getCriteriaSummary(
                  getInitialCriteriaFormState(options, { criteria: lastValidatedWave.criteria }),
                  options,
                  plan.collectivity,
              )
            : undefined;

    const parcelsQuery = useQuery({
        queryKey: [controlPlanParcelEndpoints.list, plan.uuid, 'PLANNED', filter, limit],
        queryFn: ({ signal }) =>
            api<Paginated<ControlPlanParcel>>(controlPlanParcelEndpoints.list, {
                params: {
                    controlPlanUuid: plan.uuid,
                    section: 'PLANNED',
                    ...(filter === 'ALL' ? {} : { followUpStatus: filter }),
                    limit,
                    offset: 0,
                },
                signal,
            }),
        placeholderData: keepPreviousData,
    });
    const parcels = parcelsQuery.data?.results ?? [];
    const total = parcelsQuery.data?.count ?? 0;

    // a status set in the sheet: the cards, the map and the counts show the objects as they are now
    useEffect(() => {
        const refresh = () => invalidateControlPlanQueries(queryClient);
        eventEmitter.on('UPDATE_DETECTIONS', refresh);
        return () => {
            eventEmitter.off('UPDATE_DETECTIONS', refresh);
        };
    }, [eventEmitter, queryClient]);

    const scrollToCard = (parcelUuid: string) =>
        window.setTimeout(
            () => document.getElementById(`plan-parcel-${parcelUuid}`)?.scrollIntoView({ block: 'nearest' }),
            0,
        );

    const openSheet = (parcel: ControlPlanParcel, objectUuid?: string) => {
        const first = objectUuid ?? (parcel.objects.find(isToControl) ?? parcel.objects[0])?.uuid;
        if (!first) {
            return;
        }
        setSelectedUuid(parcel.uuid);
        setSheet({ parcelUuid: parcel.uuid, objectUuid: first, objects: parcel.objects });
        // under the sheet, the map goes to the parcel: « Retour à la carte » shows it
        setFocus({ parcelUuid: parcel.uuid, nonce: Date.now() });
        scrollToCard(parcel.uuid);
        revealStackedSide(sideRef.current);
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

    const removeMutation = useMutation<void, ApiError, ControlPlanParcel>({
        mutationFn: (parcel) => api(controlPlanParcelEndpoints.remove(parcel.uuid), { method: 'POST' }),
        onSuccess: async (_, parcel) => {
            trackControlPlanEvent('Parcelle retirée', parcel.followUpStatus ?? undefined, parcel.rank);
            // the card goes, its bin with it: the focus moves to the card that takes its place
            const index = parcels.findIndex(({ uuid }) => uuid === parcel.uuid);
            const neighbour = parcels[index + 1] ?? parcels[index - 1];
            setParcelToRemove(undefined);
            if (sheet?.parcelUuid === parcel.uuid || selectedUuid === parcel.uuid) {
                closeSheet();
            }
            // its objects go back to the statuses they had before the plan
            await invalidateControlPlanQueries(queryClient, { detections: true });
            window.setTimeout(() => {
                if (!neighbour || !focusParcelCard(neighbour.uuid)) {
                    titleRef.current?.focus({ preventScroll: true });
                }
            }, 0);
        },
        onError: (error) => trackControlPlanError('Parcelle retirée', error),
    });

    const sheetParcel = sheet && parcels.find(({ uuid }) => uuid === sheet.parcelUuid);
    const sheetIndex = sheet ? parcels.findIndex(({ uuid }) => uuid === sheet.parcelUuid) : -1;
    const nextParcel = parcels.slice(sheetIndex + 1).find((parcel) => getToControlCount(parcel) > 0);

    const filterCounts: Record<FollowUpFilter, number> = {
        ALL: counters.planned,
        TO_CONTROL: counters.toControl,
        CONTROLLED: counters.controlled,
        RELEASED: counters.released,
    };
    // a state nobody is in is no filter, unless it is the one picked
    const filters = (Object.keys(FILTER_LABELS) as FollowUpFilter[]).filter(
        (value) => value !== 'RELEASED' || counters.released > 0 || filter === 'RELEASED',
    );

    const renderList = () => {
        if (parcelsQuery.isLoading) {
            return <p className={workspaceClasses.state}>Chargement des parcelles…</p>;
        }
        if (parcelsQuery.error) {
            return <ErrorAlert error={parcelsQuery.error} fallback="La liste des parcelles n’a pas pu être chargée." />;
        }
        if (!parcels.length) {
            let emptyText = 'Aucune parcelle dans cet état.';
            if (!plan.validatedWavesCount) {
                // a member without the write right, while the others prepare the plan
                emptyText = 'Le plan est en préparation\u00a0: aucune parcelle n’a encore été validée.';
            } else if (!counters.planned) {
                emptyText = 'Toutes les parcelles validées ont été retirées du plan.';
            }
            return <p className={workspaceClasses.state}>{emptyText}</p>;
        }

        return (
            <>
                <ol className={workspaceClasses.cards} aria-label="Parcelles du plan">
                    {parcels.map((parcel, index) => (
                        <ParcelCard
                            key={parcel.uuid}
                            parcel={parcel}
                            section="PLANNED"
                            highlighted={parcel.uuid === selectedUuid}
                            pending={removeMutation.isPending && removeMutation.variables?.uuid === parcel.uuid}
                            canEdit={canEdit}
                            waveShown={plan.validatedWavesCount > 1}
                            onLocate={() => {
                                trackControlPlanEvent('Parcelle localisée', 'PLANNED', index + 1);
                                locate(parcel);
                            }}
                            onVerify={() => {
                                trackControlPlanEvent('Objets ouverts', parcel.followUpStatus ?? undefined, index + 1);
                                openSheet(parcel);
                            }}
                            onRemove={() => {
                                removeMutation.reset();
                                setParcelToRemove(parcel);
                            }}
                        />
                    ))}
                </ol>
                {parcels.length < total ? (
                    <button
                        type="button"
                        className={clsx('fr-btn fr-btn--sm fr-btn--tertiary', workspaceClasses.more)}
                        disabled={parcelsQuery.isFetching}
                        onClick={() => setLimit((previous) => previous + PAGE_SIZE)}
                    >
                        Afficher{' '}
                        {formatCount(
                            Math.min(PAGE_SIZE, total - parcels.length),
                            'parcelle suivante',
                            'parcelles suivantes',
                        )}
                    </button>
                ) : null}
            </>
        );
    };

    return (
        <section className={workspaceClasses.container} aria-labelledby={`plan-title-${plan.uuid}`}>
            <div className={workspaceClasses.main}>
                <button
                    type="button"
                    className={clsx(
                        'fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-line fr-btn--icon-left',
                        workspaceClasses.back,
                    )}
                    onClick={() => {
                        trackControlPlanEvent('Retour aux plans', 'FOLLOW_UP');
                        onBackToPlans();
                    }}
                >
                    Retour aux plans de contrôle
                </button>
                {validationReport ? (
                    <ValidationReport
                        report={validationReport}
                        waveNumber={validatedWaveNumber}
                        onDismiss={onDismissValidationReport}
                    />
                ) : null}

                {/* the plan's actions on its title's lines: the criteria keep a line of their own */}
                <div className={classes.heading}>
                    <div className={classes['heading-text']}>
                        <h2 id={`plan-title-${plan.uuid}`} ref={titleRef} tabIndex={-1} className={classes.title}>
                            Votre plan de contrôle
                        </h2>
                        <p className={workspaceClasses.mention}>
                            {plan.name} · créé le {formatTimestampDay(plan.createdAt)}
                            {draftWave && !canEdit
                                ? ` · la vague ${draftWave.number} est en préparation par les membres de votre groupe`
                                : ''}
                        </p>
                    </div>
                    {/* a parcel joins the plan from the sheet of one of its objects, on the map */}
                    {canEdit && draftWave ? (
                        <div className={classes['head-actions']}>
                            <button
                                type="button"
                                className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-arrow-right-line"
                                onClick={onResumeWave}
                            >
                                Reprendre la vague {draftWave.number}
                            </button>
                        </div>
                    ) : null}
                </div>

                {criteria ? <CriteriaSummary summary={criteria} /> : null}

                <div className={workspaceClasses.panel}>
                    <div className={workspaceClasses.sort}>
                        <span id={`plan-filter-${plan.uuid}`} className={workspaceClasses.mention}>
                            État du suivi
                        </span>
                        <ul className="fr-tags-group" aria-labelledby={`plan-filter-${plan.uuid}`}>
                            {filters.map((value) => (
                                <li key={value}>
                                    <button
                                        type="button"
                                        className="fr-tag"
                                        aria-pressed={filter === value}
                                        onClick={() => {
                                            if (filter !== value) {
                                                trackControlPlanEvent('Filtre de suivi modifié', value);
                                                setLimit(PAGE_SIZE);
                                                setFilter(value);
                                            }
                                        }}
                                    >
                                        {FILTER_LABELS[value]} ({formatBigInt(filterCounts[value])})
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className={workspaceClasses.scroll} aria-busy={parcelsQuery.isFetching}>
                        {renderList()}
                    </div>
                </div>

                {/* as the wave's bar: where the plan stands, and its action on the right */}
                {counters.planned || canEdit ? (
                    <div className={workspaceClasses.bar}>
                        <div className={workspaceClasses['bar-text']}>
                            {counters.planned ? (
                                <>
                                    <p>
                                        <b>
                                            {formatCount(
                                                counters.controlled,
                                                'parcelle contrôlée',
                                                'parcelles contrôlées',
                                            )}
                                        </b>{' '}
                                        sur {formatBigInt(counters.planned)}
                                    </p>
                                    <p className={workspaceClasses.mention}>
                                        {counters.toControl
                                            ? formatCount(
                                                  counters.toControl,
                                                  'reste à contrôler',
                                                  'restent à contrôler',
                                              )
                                            : 'Toutes les parcelles du plan sont traitées'}
                                        {counters.released
                                            ? ` · ${formatCount(counters.released, 'sortie du plan', 'sorties du plan')}`
                                            : ''}
                                    </p>
                                </>
                            ) : (
                                <p>Aucune parcelle dans le plan</p>
                            )}
                        </div>
                        {canEdit ? (
                            <div className={workspaceClasses['bar-actions']}>
                                {/* the next step once nothing is left to control, a way out before */}
                                <button
                                    type="button"
                                    className={clsx('fr-btn', counters.toControl && 'fr-btn--secondary')}
                                    onClick={onClosePlan}
                                >
                                    Clôturer le plan
                                </button>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>

            <div ref={sideRef} className={workspaceClasses.side}>
                {/* the map stays mounted under the sheet: it keeps its view, and is not loaded again */}
                <div className={clsx(workspaceClasses.layer, sheet && workspaceClasses.covered)}>
                    <PlanMap
                        parcels={parcels}
                        highlightedUuid={selectedUuid}
                        focus={focus}
                        emptyText="Aucun objet dans les parcelles de la liste."
                        listKey={filter}
                        followUp
                        onParcelClick={(parcel) => {
                            locate(parcel);
                            scrollToCard(parcel.uuid);
                        }}
                        onObjectClick={(parcel, objectUuid) => openSheet(parcel, objectUuid)}
                    />
                </div>
                {sheet ? (
                    <div className={workspaceClasses.layer}>
                        <ObjectSheet
                            mode="follow-up"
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

            <ConfirmModal
                opened={!!parcelToRemove}
                title="Retirer la parcelle du plan"
                confirmLabel="Retirer du plan"
                pending={removeMutation.isPending}
                error={removeMutation.isError ? removeMutation.error : null}
                errorFallback="La parcelle n’a pas été retirée, veuillez réessayer."
                onConfirm={() => parcelToRemove && removeMutation.mutate(parcelToRemove)}
                onClose={() => setParcelToRemove(undefined)}
            >
                <p>
                    {parcelToRemove ? (
                        <>
                            La parcelle <b>{getParcelName(parcelToRemove)}</b>
                            {parcelToRemove.commune ? ` (${parcelToRemove.commune.name})` : ''} sort du plan.
                        </>
                    ) : null}
                </p>
                <p>
                    Ses objets encore «&nbsp;À&nbsp;contrôler&nbsp;» retrouvent le statut qu’ils avaient avant le plan
                    («&nbsp;Non contrôlé&nbsp;» le plus souvent), et ceux que le plan avait fait passer de «&nbsp;Non
                    vérifié&nbsp;» à «&nbsp;Suspect&nbsp;» redeviennent «&nbsp;Non vérifié&nbsp;». Vous pourrez la
                    rajouter depuis la fiche d’un de ses objets sur la carte.
                </p>
            </ConfirmModal>
        </section>
    );
};

export default Component;
