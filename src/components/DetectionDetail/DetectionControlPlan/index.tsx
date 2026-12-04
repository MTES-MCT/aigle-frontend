import React, { useEffect } from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import { ControlPlanObjectState, ControlPlanObjectStatus, ControlPlanParcel } from '@/models/control-plan';
import { DetectionObjectDetail } from '@/models/detection-object';
import {
    CONTROL_PLAN_PAGE_COLLECTIVITY_PARAM,
    CONTROL_PLAN_PAGE_GROUP_PARAM,
    CONTROL_PLAN_PAGE_PLAN_PARAM,
    CONTROL_PLAN_QUERY_KEY,
    formatCount,
    getErrorMessages,
    invalidateControlPlanQueries,
    trackControlPlanError,
    trackControlPlanEvent,
} from '@/routes/ControlPlan/utils';
import { useAuth } from '@/store/slices/auth';
import { useMap } from '@/store/slices/map';
import api, { ApiError } from '@/utils/api';
import { Button } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconArrowRight, IconPlus } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import classes from './index.module.scss';

const PLAN_PAGE = '/control-plan';
const TO_CONTROL = '« À contrôler »';

const STATE_TEXTS: Record<Exclude<ControlPlanObjectState, 'ADDABLE' | 'NO_PLAN'>, string> = {
    OBJECT_IN_PLAN: 'Cet objet est dans votre plan de contrôle.',
    PARCEL_IN_PLAN: 'La parcelle de cet objet est dans votre plan de contrôle.',
    IN_PREPARATION:
        'Votre plan de contrôle est en préparation : vous pourrez y ajouter la parcelle de cet objet une fois le plan validé.',
    NO_PARCEL: 'Cet objet n’est rattaché à aucune parcelle : il ne peut pas entrer dans votre plan de contrôle.',
    NOTHING_TO_CONTROL: `La parcelle de cet objet n’est pas dans votre plan de contrôle, et aucun de ses objets ne peut passer ${TO_CONTROL}.`,
};

const NOT_IN_PLAN_TEXT = 'La parcelle de cet objet n’est pas dans votre plan de contrôle.';

const getText = ({ state, canEdit, plannableObjectsCount, commune }: ControlPlanObjectStatus) => {
    if (state === 'NO_PLAN') {
        return `Aucun plan de contrôle n’est en cours sur ${commune.name}.`;
    }
    if (state !== 'ADDABLE') {
        return STATE_TEXTS[state];
    }
    // what the button does is said to those who have it
    return canEdit
        ? `${NOT_IN_PLAN_TEXT} L’ajouter passe ${formatCount(plannableObjectsCount ?? 0, 'objet')} de la parcelle ${TO_CONTROL}.`
        : NOT_IN_PLAN_TEXT;
};

// The plan page opens on the plan, or on a new plan of the group on the parcel's commune, keeping the objects
// filter of the query as the header links do.
const getPlanPageLink = ({ controlPlan, userGroup, commune }: ControlPlanObjectStatus) => {
    const params = new URLSearchParams(window.location.search);
    params.delete(CONTROL_PLAN_PAGE_PLAN_PARAM);
    params.delete(CONTROL_PLAN_PAGE_GROUP_PARAM);
    params.delete(CONTROL_PLAN_PAGE_COLLECTIVITY_PARAM);
    if (controlPlan) {
        params.set(CONTROL_PLAN_PAGE_PLAN_PARAM, controlPlan.uuid);
    } else {
        params.set(CONTROL_PLAN_PAGE_GROUP_PARAM, userGroup.uuid);
        params.set(CONTROL_PLAN_PAGE_COLLECTIVITY_PARAM, commune.uuid);
    }

    return `${PLAN_PAGE}?${params.toString()}`;
};

interface ComponentProps {
    detectionObject: DetectionObjectDetail;
}

/** At the bottom of the sheet on the map: the object in the agent's control plan, or the way into one. */
const Component: React.FC<ComponentProps> = ({ detectionObject }: ComponentProps) => {
    const canAccessControlPlan = useAuth((state) => state.canAccessControlPlan());
    const { eventEmitter } = useMap();
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const { data: statuses, refetch } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'object-status', detectionObject.uuid],
        queryFn: ({ signal }) =>
            api<ControlPlanObjectStatus[]>(controlPlanEndpoints.objectStatus, {
                params: { detectionObjectUuid: detectionObject.uuid },
                signal,
            }),
        enabled: canAccessControlPlan,
        // the plan moves on in the other tabs too
        refetchOnWindowFocus: true,
    });

    // an edit of the sheet (a status, the type) changes what the plan can take
    useEffect(() => {
        const refresh = () => refetch();
        eventEmitter.on('UPDATE_DETECTION_DETAIL', refresh);

        return () => {
            eventEmitter.off('UPDATE_DETECTION_DETAIL', refresh);
        };
    }, [eventEmitter, refetch]);

    const mutation = useMutation<ControlPlanParcel, ApiError, ControlPlanObjectStatus>({
        mutationFn: ({ controlPlan }) => {
            // an addable parcel has both
            if (!controlPlan || !detectionObject.parcel) {
                throw new Error('No plan or no parcel to add');
            }

            return api<ControlPlanParcel>(controlPlanEndpoints.addParcel(controlPlan.uuid), {
                method: 'POST',
                body: { parcelUuid: detectionObject.parcel.uuid },
            });
        },
        onSuccess: async (planParcel, status) => {
            trackControlPlanEvent(
                'Parcelle ajoutée depuis la fiche',
                status.userGroup.userGroupType,
                planParcel.objectsCount,
            );
            notifications.show({
                title: 'Parcelle ajoutée au plan de contrôle',
                message: `${formatCount(planParcel.objectsCount, 'objet passé', 'objets passés')} ${TO_CONTROL}.`,
            });
            // the object's own status may have changed: the map and the sheet show it
            eventEmitter.emit('UPDATE_DETECTIONS');
            eventEmitter.emit('UPDATE_DETECTION_DETAIL');
            await invalidateControlPlanQueries(queryClient, { detections: true });
        },
        onError: (error) => {
            trackControlPlanError('Ajout depuis la fiche', error);
            notifications.show({
                color: 'red',
                title: 'La parcelle n’a pas été ajoutée au plan',
                message: getErrorMessages(error, 'Veuillez réessayer.').join(' '),
            });
            // the plan may have changed meanwhile: validated, closed, the parcel added by a colleague
            refetch();
        },
    });

    if (!canAccessControlPlan || !statuses?.length) {
        return null;
    }

    const openPlanPage = (event: React.MouseEvent<HTMLAnchorElement>, status: ControlPlanObjectStatus) => {
        event.preventDefault();
        trackControlPlanEvent(
            status.controlPlan ? 'Plan ouvert depuis la fiche' : 'Création ouverte depuis la fiche',
            status.state,
        );
        navigate(getPlanPageLink(status));
    };

    const renderStatus = (status: ControlPlanObjectStatus) => {
        const { state, canEdit, controlPlan } = status;
        let action: React.ReactNode = null;
        let hint: string | null = null;

        if (state === 'ADDABLE' && canEdit) {
            action = (
                <Button
                    fullWidth
                    size="xs"
                    leftSection={<IconPlus size={20} />}
                    loading={mutation.isPending && mutation.variables?.controlPlan?.uuid === controlPlan?.uuid}
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate(status)}
                >
                    Ajouter au plan de contrôle
                </Button>
            );
        } else if (!controlPlan && canEdit) {
            action = (
                <Button
                    component="a"
                    href={getPlanPageLink(status)}
                    fullWidth
                    size="xs"
                    leftSection={<IconPlus size={20} />}
                    onClick={(event: React.MouseEvent<HTMLAnchorElement>) => openPlanPage(event, status)}
                >
                    Créer un plan sur {status.commune.name}
                </Button>
            );
        } else if (controlPlan) {
            action = (
                <Button
                    component="a"
                    href={getPlanPageLink(status)}
                    fullWidth
                    size="xs"
                    variant="light"
                    leftSection={<IconArrowRight size={20} />}
                    onClick={(event: React.MouseEvent<HTMLAnchorElement>) => openPlanPage(event, status)}
                >
                    Accéder au plan de contrôle
                </Button>
            );
        }

        if (!canEdit && !controlPlan) {
            hint = 'Seuls les membres ayant le droit d’écriture sur le groupe peuvent créer ses plans de contrôle.';
        } else if (!canEdit && state === 'ADDABLE') {
            hint = 'Seuls les membres ayant le droit d’écriture sur le groupe peuvent y ajouter des parcelles.';
        }

        return (
            <div key={`${status.userGroup.uuid}-${controlPlan?.uuid ?? 'none'}`} className={classes.status}>
                {/* several plans cover the parcel (its commune, its EPCI), or the agent belongs to several groups */}
                {statuses.length > 1 ? (
                    <p className={classes.group}>
                        {controlPlan ? controlPlan.name : status.userGroup.name}
                        {controlPlan && new Set(statuses.map(({ userGroup }) => userGroup.uuid)).size > 1
                            ? ` · ${status.userGroup.name}`
                            : ''}
                    </p>
                ) : null}
                <p className={classes.text}>{getText(status)}</p>
                {hint ? <p className={classes.hint}>{hint}</p> : null}
                {action}
            </div>
        );
    };

    return (
        <section className={classes.container} aria-labelledby={`control-plan-${detectionObject.uuid}`}>
            <h2 id={`control-plan-${detectionObject.uuid}`} className={classes.title}>
                Plan de contrôle
            </h2>
            {statuses.map(renderStatus)}
        </section>
    );
};

export default Component;
