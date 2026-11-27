import React, { useState } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import Select from '@/components/dsfr/Select';
import LayoutBase from '@/components/LayoutBase';
import Loader from '@/components/ui/Loader';
import { ControlPlan, ControlPlanGroup } from '@/models/control-plan';
import { useActiveControlPlans } from '@/routes/ControlPlan/active-plans-query';
import ActivePlan from '@/routes/ControlPlan/ActivePlan';
import ClosedPlans from '@/routes/ControlPlan/ClosedPlans';
import ErrorAlert from '@/routes/ControlPlan/ErrorAlert';
import NoZoneAlert from '@/routes/ControlPlan/NoZoneAlert';
import Prerequisites from '@/routes/ControlPlan/Prerequisites';
import { hasNoZone, usePrerequisites } from '@/routes/ControlPlan/prerequisites-query';
import {
    CONTROL_PLAN_QUERY_KEY,
    invalidateControlPlanQueries,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import api, { ApiError } from '@/utils/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import classes from './index.module.scss';

// `?plan=<uuid>` opens the group of that plan (the Suivi page links to it)
const getRequestedPlanUuid = () => new URLSearchParams(window.location.search).get('plan');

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
            <p className={classes.lead}>
                Identifiez les parcelles à contrôler en priorité pour optimiser votre action sur le terrain.
            </p>
            <ol className={classes.steps}>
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

const GroupPlans: React.FC<{ group: ControlPlanGroup }> = ({ group }) => {
    // the plan just created: its first step takes the focus
    const [createdPlanUuid, setCreatedPlanUuid] = useState<string>();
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
            {activePlan ? (
                <ActivePlan
                    key={activePlan.uuid}
                    plan={activePlan}
                    focusOnMount={activePlan.uuid === createdPlanUuid}
                />
            ) : (
                <NoPlan group={group} onCreated={(plan) => setCreatedPlanUuid(plan.uuid)} />
            )}
            {closedPlans.length ? <ClosedPlans plans={closedPlans} /> : null}
        </>
    );
};

const Component: React.FC = () => {
    const [selectedGroupUuid, setSelectedGroupUuid] = useState<string>();
    const {
        data: groups,
        isLoading,
        error,
    } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'groups'],
        queryFn: ({ signal }) => api<ControlPlanGroup[]>(controlPlanEndpoints.groups, { signal }),
    });
    const requestedPlanUuid = getRequestedPlanUuid();
    const { data: activePlans, isLoading: activePlansLoading } = useActiveControlPlans(!!requestedPlanUuid);
    const requestedGroupUuid = activePlans?.find(({ uuid }) => uuid === requestedPlanUuid)?.userGroup.uuid;

    // without a choice, the group of the plan asked for, else one whose plan is running
    const group =
        groups?.find(({ uuid }) => uuid === selectedGroupUuid) ??
        groups?.find(({ uuid }) => uuid === requestedGroupUuid) ??
        groups?.find(({ activeControlPlanUuid }) => !!activeControlPlanUuid) ??
        groups?.[0];

    return (
        <LayoutBase title="Plan de contrôle">
            <div className={classes.container}>
                <div className={classes.header}>
                    <h1>Plan de contrôle</h1>
                    {groups && groups.length > 1 && group ? (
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
                {group && !(requestedPlanUuid && activePlansLoading) ? (
                    <GroupPlans key={group.uuid} group={group} />
                ) : null}
            </div>
        </LayoutBase>
    );
};

export default Component;
