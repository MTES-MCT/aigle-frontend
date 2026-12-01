import React, { useEffect, useMemo, useRef, useState } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import Select from '@/components/dsfr/Select';
import LayoutBase from '@/components/LayoutBase';
import Loader from '@/components/ui/Loader';
import { ControlPlan, ControlPlanGroup } from '@/models/control-plan';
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
import Prerequisites from '@/routes/ControlPlan/Prerequisites';
import { hasNoZone, usePrerequisites } from '@/routes/ControlPlan/prerequisites-query';
import {
    CONTROL_PLAN_PAGE_GROUP_PARAM,
    CONTROL_PLAN_PAGE_PLAN_PARAM,
    CONTROL_PLAN_QUERY_KEY,
    formatCount,
    invalidateControlPlanQueries,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import api, { ApiError } from '@/utils/api';
import { scrollBelowHeader } from '@/utils/html';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';

const getRequestedParam = (name: string) => new URLSearchParams(window.location.search).get(name);

const STEPS = [
    'Définissez vos critères prioritaires (ex. les constructions en dur, en zones inondables)',
    'Aigle vous propose une liste de parcelles à contrôler en priorité',
    'Une fois validée, accédez à cette liste simplement pour suivre votre action dans le temps',
];

const NoPlan: React.FC<{ group: ControlPlanGroup; onCreated: (plan: ControlPlan) => void }> = ({
    group,
    onCreated,
}) => {
    const queryClient = useQueryClient();
    const { data: prerequisites } = usePrerequisites(group.uuid);
    const noZone = hasNoZone(prerequisites);

    const mutation = useMutation<ControlPlan, ApiError>({
        mutationFn: () =>
            api<ControlPlan>(controlPlanEndpoints.create, { method: 'POST', body: { userGroupUuid: group.uuid } }),
        onSuccess: async (plan) => {
            trackControlPlanEvent('Plan créé', group.userGroupType);
            await invalidateControlPlanQueries(queryClient);
            onCreated(plan);
        },
        onError: (error) => {
            trackControlPlanError('Création du plan', error);
            // a member of the group created it meanwhile: it shows up
            invalidateControlPlanQueries(queryClient);
        },
    });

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
            {mutation.isError ? (
                <ErrorAlert
                    className={classes.measure}
                    error={mutation.error}
                    fallback="Le plan n’a pas pu être créé, veuillez réessayer."
                />
            ) : null}
            {group.canEdit ? (
                <div>
                    <button
                        type="button"
                        className="fr-btn fr-btn--lg fr-btn--icon-left fr-icon-add-line"
                        disabled={noZone || mutation.isPending}
                        onClick={() => mutation.mutate()}
                    >
                        {mutation.isPending ? 'Création du plan…' : 'Créer mon plan de contrôle'}
                    </button>
                </div>
            ) : (
                <p className={classes.hint}>
                    Seuls les membres ayant le droit d’écriture sur le groupe peuvent créer son plan de contrôle.
                </p>
            )}

            <Prerequisites userGroupUuid={group.uuid} />
        </div>
    );
};

// The plan just closed or deleted: the page falls back on its introduction, this says why. It takes the focus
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
                        ? ` ${formatCount(endedPlan.toControl, 'parcelle reste', 'parcelles restent')} « À contrôler » : ${endedPlan.toControl > 1 ? 'elles gardent' : 'elle garde'} ce statut, et votre prochain plan pourra ${endedPlan.toControl > 1 ? 'les' : 'la'} reprendre.`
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

const GroupPlans: React.FC<{ group: ControlPlanGroup }> = ({ group }) => {
    const { workspace } = useControlPlanLayout();
    // the plan just created: its first step takes the focus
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

    if (isLoading) {
        return <Loader className={classes.loader} />;
    }

    if (error || !plans) {
        return <ErrorAlert error={error} fallback="Le plan de contrôle n’a pas pu être chargé." />;
    }

    const activePlan = plans.find(({ controlPlanStatus }) => controlPlanStatus === 'ACTIVE');
    const closedPlans = plans.filter(({ controlPlanStatus }) => controlPlanStatus === 'CLOSED');

    return (
        <>
            {endedPlan && !activePlan ? (
                <EndedPlanNotice endedPlan={endedPlan} onDismiss={() => setEndedPlan(undefined)} />
            ) : null}
            {activePlan ? (
                <ActivePlan
                    key={activePlan.uuid}
                    plan={activePlan}
                    // the most recent closed plan: its criteria prefill the new one
                    previousPlanWave={closedPlans[0]?.lastValidatedWave ?? null}
                    focusOnMount={activePlan.uuid === createdPlanUuid}
                    onEnded={setEndedPlan}
                />
            ) : (
                <NoPlan
                    group={group}
                    onCreated={(plan) => {
                        setEndedPlan(undefined);
                        setCreatedPlanUuid(plan.uuid);
                    }}
                />
            )}
            {/* the workspace fills the screen: the history waits for the plan's own pages */}
            {closedPlans.length && !workspace ? <ClosedPlans plans={closedPlans} /> : null}
        </>
    );
};

const Component: React.FC = () => {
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
    const requestedPlanUuid = getRequestedParam(CONTROL_PLAN_PAGE_PLAN_PARAM);
    const { data: activePlans, isLoading: activePlansLoading } = useActiveControlPlans(!!requestedPlanUuid);
    const requestedGroupUuid =
        activePlans?.find(({ uuid }) => uuid === requestedPlanUuid)?.userGroup.uuid ??
        getRequestedParam(CONTROL_PLAN_PAGE_GROUP_PARAM);

    // without a choice, the group asked for (by its plan, or itself), else one whose plan is running
    const group =
        groups?.find(({ uuid }) => uuid === selectedGroupUuid) ??
        groups?.find(({ uuid }) => uuid === requestedGroupUuid) ??
        groups?.find(({ activeControlPlanUuid }) => !!activeControlPlanUuid) ??
        groups?.[0];
    const severalGroups = !!groups && groups.length > 1;
    // the wave's workspace heads itself, the follow-up's too, but for the group to switch to
    const headerShown = !workspace || (workspace === 'follow-up' && severalGroups);

    return (
        <LayoutBase title="Plan de contrôle">
            <div className={clsx(classes.container, workspace && classes.workspace)}>
                {/* hidden, the page keeps its title for screen readers */}
                <div className={headerShown ? classes.header : 'fr-sr-only'}>
                    <h1>Plan de contrôle</h1>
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
                            Le plan de contrôle se prépare pour un groupe : vous n’appartenez à aucun groupe qui y a
                            accès.
                        </p>
                    </div>
                ) : null}
                <ControlPlanLayoutContext.Provider value={layout}>
                    {group && !(requestedPlanUuid && activePlansLoading) ? (
                        <GroupPlans key={group.uuid} group={group} />
                    ) : null}
                </ControlPlanLayoutContext.Provider>
            </div>
        </LayoutBase>
    );
};

export default Component;
