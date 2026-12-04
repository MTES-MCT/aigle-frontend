import React, { useEffect, useMemo, useRef, useState } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import Select from '@/components/dsfr/Select';
import LayoutBase from '@/components/LayoutBase';
import Loader from '@/components/ui/Loader';
import { ControlPlan, ControlPlanCollectivityOption, ControlPlanGroup } from '@/models/control-plan';
import { useActiveControlPlans } from '@/routes/ControlPlan/active-plans-query';
import ActivePlan, { EndedPlan } from '@/routes/ControlPlan/ActivePlan';
import ClosedPlans from '@/routes/ControlPlan/ClosedPlans';
import ErrorAlert from '@/routes/ControlPlan/ErrorAlert';
import {
    ControlPlanLayoutContext,
    ControlPlanWorkspace,
    useControlPlanLayout,
} from '@/routes/ControlPlan/layout-context';
import NoZoneAlert from '@/routes/ControlPlan/NoZoneAlert';
import PlansList from '@/routes/ControlPlan/PlansList';
import Prerequisites from '@/routes/ControlPlan/Prerequisites';
import { hasNoZone, usePrerequisites } from '@/routes/ControlPlan/prerequisites-query';
import {
    CONTROL_PLAN_PAGE_COLLECTIVITY_PARAM,
    CONTROL_PLAN_PAGE_GROUP_PARAM,
    CONTROL_PLAN_PAGE_PLAN_PARAM,
    CONTROL_PLAN_QUERY_KEY,
    formatCount,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import WaveStepper from '@/routes/ControlPlan/WaveStepper';
import api from '@/utils/api';
import { scrollBelowHeader } from '@/utils/html';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useSearchParams } from 'react-router-dom';
import classes from './index.module.scss';

const STEPS = [
    'Choisissez une commune ou un EPCI, puis vos critères prioritaires (ex. les constructions en dur, en zones inondables)',
    'Aigle vous propose une liste de parcelles à contrôler en priorité',
    'Une fois validée, accédez à cette liste simplement pour suivre votre action dans le temps',
];

// What the group's page shows: its plans, one of them, or a new one being prepared.
type View = { kind: 'list' } | { kind: 'plan'; uuid: string } | { kind: 'new' };

// The plan just closed or deleted: the page falls back on the group's plans, this says why. It takes the focus
// the plan's button had.
const EndedPlanNotice: React.FC<{ endedPlan: EndedPlan; onDismiss: () => void }> = ({ endedPlan, onDismiss }) => {
    const titleRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        titleRef.current?.focus({ preventScroll: true });
        scrollBelowHeader(titleRef.current);
    }, []);

    return (
        <div className={clsx('fr-alert fr-alert--success', classes.alert, classes.measure)}>
            <h2 ref={titleRef} tabIndex={-1} className="fr-alert__title">
                {endedPlan.action === 'close' ? 'Plan clôturé' : 'Plan supprimé'}
            </h2>
            {endedPlan.action === 'close' ? (
                <p>
                    «&nbsp;{endedPlan.name}&nbsp;» a rejoint les plans clôturés.
                    {endedPlan.toControl
                        ? ` ${formatCount(endedPlan.toControl, 'parcelle reste', 'parcelles restent')} « À contrôler » : ${endedPlan.toControl > 1 ? 'elles gardent' : 'elle garde'} ce statut, et votre prochain plan pourra ${endedPlan.toControl > 1 ? 'les' : 'la'} reprendre.`
                        : ''}
                </p>
            ) : (
                <p>Aucun statut n’a été modifié.</p>
            )}
            <button type="button" className="fr-btn--close fr-btn" title="Masquer le message" onClick={onDismiss}>
                Masquer le message
            </button>
        </div>
    );
};

interface OverviewProps {
    group: ControlPlanGroup;
    activePlans: ControlPlan[];
    onOpen: (plan: ControlPlan) => void;
    onNew: () => void;
}

// The group's plans running now, one per collectivity, and the way to start another.
const Overview: React.FC<OverviewProps> = ({ group, activePlans, onOpen, onNew }: OverviewProps) => {
    const { data: prerequisites } = usePrerequisites(group.uuid);
    const noZone = hasNoZone(prerequisites);
    const newButton = group.canEdit ? (
        <div>
            <button
                type="button"
                className={clsx(
                    'fr-btn fr-btn--icon-left fr-icon-add-line',
                    activePlans.length ? 'fr-btn--secondary' : 'fr-btn--lg',
                )}
                disabled={noZone}
                onClick={onNew}
            >
                {activePlans.length ? 'Nouveau plan de contrôle' : 'Créer mon plan de contrôle'}
            </button>
        </div>
    ) : (
        <p className={classes.hint}>
            Seuls les membres ayant le droit d’écriture sur le groupe peuvent créer ses plans de contrôle.
        </p>
    );

    if (!activePlans.length) {
        return (
            <div className={classes.intro}>
                <p className={clsx('fr-text--lead', classes.measure)}>
                    Identifiez les parcelles à contrôler en priorité pour optimiser votre action sur le terrain.
                </p>
                <ol className={classes.measure}>
                    {STEPS.map((step) => (
                        <li key={step}>{step}</li>
                    ))}
                </ol>
                {noZone ? <NoZoneAlert className={classes.measure} /> : null}
                {newButton}
                <Prerequisites userGroupUuid={group.uuid} />
            </div>
        );
    }

    return (
        <section className={classes.plans} aria-labelledby="active-control-plans">
            <div className={classes['plans-head']}>
                <div>
                    <h2 id="active-control-plans" className={classes['plans-title']}>
                        Plans en cours
                    </h2>
                    <p className={classes.hint}>Un plan par commune ou par EPCI, mené par votre groupe.</p>
                </div>
                {newButton}
            </div>
            {noZone ? <NoZoneAlert className={classes.measure} /> : null}
            <PlansList plans={activePlans} onOpen={onOpen} />
        </section>
    );
};

interface GroupPlansProps {
    group: ControlPlanGroup;
    // asked for in the url: a plan, or a new one on a collectivity
    requestedPlanUuid: string | null;
    requestedCollectivityUuid: string | null;
    onViewChange: (view: View) => void;
}

const GroupPlans: React.FC<GroupPlansProps> = ({
    group,
    requestedPlanUuid,
    requestedCollectivityUuid,
    onViewChange,
}: GroupPlansProps) => {
    const { workspace } = useControlPlanLayout();
    // none: chosen from the url, else the only plan running, else the list
    const [view, setView] = useState<View>();
    // the plan just created: its proposal takes the focus
    const [createdPlanUuid, setCreatedPlanUuid] = useState<string>();
    const [endedPlan, setEndedPlan] = useState<EndedPlan>();
    const {
        data: plans,
        isLoading,
        error,
    } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'list', group.uuid],
        queryFn: ({ signal }) =>
            api<ControlPlan[]>(controlPlanEndpoints.list, { params: { userGroupUuid: group.uuid }, signal }),
    });
    const { data: requestedCollectivity, isLoading: requestedCollectivityLoading } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'collectivities', group.uuid, requestedCollectivityUuid],
        queryFn: async ({ signal }) => {
            const [collectivity] = await api<ControlPlanCollectivityOption[]>(controlPlanEndpoints.collectivities, {
                params: { userGroupUuid: group.uuid, collectivityUuid: requestedCollectivityUuid },
                signal,
            });
            return collectivity ?? null;
        },
        enabled: !!requestedCollectivityUuid && group.canEdit,
        staleTime: Infinity,
    });

    const activePlans = useMemo(
        () => plans?.filter(({ controlPlanStatus }) => controlPlanStatus === 'ACTIVE') ?? [],
        [plans],
    );

    let shownView: View | undefined = view;
    if (!shownView && plans) {
        const requestedPlan = activePlans.find(({ uuid }) => uuid === requestedPlanUuid);
        if (requestedPlan) {
            shownView = { kind: 'plan', uuid: requestedPlan.uuid };
        } else if (requestedCollectivityUuid && group.canEdit) {
            // a plan already running there opens instead
            const running = activePlans.find(({ collectivity }) => collectivity?.uuid === requestedCollectivityUuid);
            shownView = running ? { kind: 'plan', uuid: running.uuid } : { kind: 'new' };
        } else if (activePlans.length === 1) {
            shownView = { kind: 'plan', uuid: activePlans[0].uuid };
        } else {
            shownView = { kind: 'list' };
        }
    }

    const shownPlanUuid = shownView?.kind === 'plan' ? shownView.uuid : null;
    useEffect(() => {
        if (shownView) {
            onViewChange(shownView);
        }
        // the url follows the view, not the other way round
    }, [shownView?.kind, shownPlanUuid]);

    if (isLoading || (requestedCollectivityUuid && requestedCollectivityLoading)) {
        return <Loader className={classes.loader} />;
    }

    if (error || !plans || !shownView) {
        return <ErrorAlert error={error} fallback="Les plans de contrôle n’ont pas pu être chargés." />;
    }

    const closedPlans = plans.filter(({ controlPlanStatus }) => controlPlanStatus === 'CLOSED');
    const showList = () => {
        setCreatedPlanUuid(undefined);
        setView({ kind: 'list' });
    };
    const openPlan = (planUuid: string) => {
        setEndedPlan(undefined);
        setView({ kind: 'plan', uuid: planUuid });
    };
    // the most recent plan of the group with a validated wave: its criteria prefill a new one
    const previousPlanWave = plans.find(({ lastValidatedWave }) => !!lastValidatedWave)?.lastValidatedWave ?? null;

    if (shownView.kind === 'plan') {
        const plan = activePlans.find(({ uuid }) => uuid === shownView.uuid);
        if (plan) {
            return (
                <ActivePlan
                    key={plan.uuid}
                    plan={plan}
                    previousPlanWave={plan.uuid === createdPlanUuid ? null : previousPlanWave}
                    focusOnMount={plan.uuid === createdPlanUuid}
                    onEnded={(ended) => {
                        setEndedPlan(ended);
                        showList();
                    }}
                    onBackToPlans={showList}
                    onOpenPlan={openPlan}
                />
            );
        }
    }

    if (shownView.kind === 'new') {
        return (
            <WaveStepper
                userGroupUuid={group.uuid}
                previousPlanWave={previousPlanWave}
                requestedCollectivity={requestedCollectivity ?? null}
                focusOnMount={!!view}
                onBackToPlans={showList}
                onCreated={(plan) => {
                    trackControlPlanEvent('Plan créé', group.userGroupType);
                    setCreatedPlanUuid(plan.uuid);
                    openPlan(plan.uuid);
                }}
                onOpenPlan={openPlan}
                onValidated={() => undefined}
            />
        );
    }

    return (
        <>
            {endedPlan ? <EndedPlanNotice endedPlan={endedPlan} onDismiss={() => setEndedPlan(undefined)} /> : null}
            <Overview
                group={group}
                activePlans={activePlans}
                onOpen={(plan) => {
                    trackControlPlanEvent('Plan ouvert', plan.collectivity?.geoZoneType);
                    openPlan(plan.uuid);
                }}
                onNew={() => {
                    trackControlPlanEvent('Nouveau plan', group.userGroupType, activePlans.length);
                    setEndedPlan(undefined);
                    setView({ kind: 'new' });
                }}
            />
            {/* the workspace fills the screen: the history waits for the plan's own pages */}
            {closedPlans.length && !workspace ? <ClosedPlans plans={closedPlans} /> : null}
        </>
    );
};

const Component: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    // read once: the page writes its view back to the url
    const [requested] = useState(() => ({
        plan: searchParams.get(CONTROL_PLAN_PAGE_PLAN_PARAM),
        group: searchParams.get(CONTROL_PLAN_PAGE_GROUP_PARAM),
        collectivity: searchParams.get(CONTROL_PLAN_PAGE_COLLECTIVITY_PARAM),
    }));
    const [selectedGroupUuid, setSelectedGroupUuid] = useState<string>();
    const [workspace, setWorkspace] = useState<ControlPlanWorkspace | null>(null);
    const layout = useMemo(() => ({ workspace, setWorkspace }), [workspace]);
    const {
        data: groups,
        isLoading,
        error,
    } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'groups'],
        queryFn: ({ signal }) => api<ControlPlanGroup[]>(controlPlanEndpoints.groups, { signal }),
    });
    const { data: activePlans, isLoading: activePlansLoading } = useActiveControlPlans(!!requested.plan);
    const requestedGroupUuid =
        activePlans?.find(({ uuid }) => uuid === requested.plan)?.userGroup.uuid ?? requested.group;

    // without a choice, the group asked for (by its plan, or itself), else one whose plans are running
    const group =
        groups?.find(({ uuid }) => uuid === selectedGroupUuid) ??
        groups?.find(({ uuid }) => uuid === requestedGroupUuid) ??
        groups?.find(({ activeControlPlans }) => activeControlPlans.length > 0) ??
        groups?.[0];
    const severalGroups = !!groups && groups.length > 1;
    // the wave's workspace heads itself, the follow-up's too, but for the group to switch to
    const headerShown = !workspace || (workspace === 'follow-up' && severalGroups);
    // the url asks for these until the agent moves on
    const stillRequested = !selectedGroupUuid;

    return (
        <LayoutBase title="Plan de contrôle">
            <div className={clsx(classes.container, workspace && classes.workspace)}>
                {/* hidden, the page keeps its title for screen readers */}
                <div
                    className={
                        headerShown ? clsx(classes.header, workspace && classes['workspace-header']) : 'fr-sr-only'
                    }
                >
                    {/* the follow-up heads itself: only the group to switch to stays in sight */}
                    <h1 className={clsx(workspace && 'fr-sr-only')}>Plan de contrôle</h1>
                    {groups && severalGroups && group && headerShown ? (
                        <Select
                            label="Groupe"
                            className={classes['group-select']}
                            value={group.uuid}
                            options={groups.map(({ uuid, name }) => ({ value: uuid, label: name }))}
                            onChange={(uuid) => {
                                const selected = groups.find((item) => item.uuid === uuid);
                                trackControlPlanEvent('Groupe sélectionné', selected?.userGroupType);
                                setSelectedGroupUuid(uuid);
                            }}
                        />
                    ) : null}
                </div>

                {isLoading ? <Loader className={classes.loader} /> : null}
                {error ? <ErrorAlert error={error} fallback="Vos groupes n’ont pas pu être chargés." /> : null}
                {groups && !groups.length ? (
                    <div className={clsx('fr-alert fr-alert--info', classes.alert)}>
                        <h2 className="fr-alert__title">Aucun groupe</h2>
                        <p>
                            Le plan de contrôle se prépare pour un groupe&nbsp;: vous n’appartenez à aucun groupe qui y
                            a accès.
                        </p>
                    </div>
                ) : null}
                <ControlPlanLayoutContext.Provider value={layout}>
                    {group && !(requested.plan && activePlansLoading) ? (
                        <GroupPlans
                            key={group.uuid}
                            group={group}
                            requestedPlanUuid={stillRequested ? requested.plan : null}
                            requestedCollectivityUuid={
                                stillRequested && group.uuid === requested.group ? requested.collectivity : null
                            }
                            onViewChange={(view) =>
                                // the objects filter rides along in the query, as across the app's pages
                                setSearchParams(
                                    (params) => {
                                        const next = new URLSearchParams(params);
                                        next.delete(CONTROL_PLAN_PAGE_PLAN_PARAM);
                                        next.delete(CONTROL_PLAN_PAGE_GROUP_PARAM);
                                        next.delete(CONTROL_PLAN_PAGE_COLLECTIVITY_PARAM);
                                        if (view.kind === 'plan') {
                                            next.set(CONTROL_PLAN_PAGE_PLAN_PARAM, view.uuid);
                                        } else {
                                            next.set(CONTROL_PLAN_PAGE_GROUP_PARAM, group.uuid);
                                        }
                                        return next;
                                    },
                                    { replace: true },
                                )
                            }
                        />
                    ) : null}
                </ControlPlanLayoutContext.Provider>
            </div>
        </LayoutBase>
    );
};

export default Component;
