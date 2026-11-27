import React from 'react';

import { controlPlanEndpoints } from '@/api/endpoints';
import ToggleSwitch from '@/components/dsfr/ToggleSwitch';
import { ControlPlanGroup } from '@/models/control-plan';
import { ObjectsFilter } from '@/models/detection-filter';
import { CONTROL_PLAN_QUERY_KEY, trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useNavigate } from 'react-router-dom';
import classes from './index.module.scss';

const PLAN_PAGE = '/control-plan';

interface ComponentProps {
    objectsFilter: ObjectsFilter;
    onChange: (controlPlan: boolean) => void;
}

/**
 * Above the filters of the map: the agent's control plan, or the button that starts one. A member without the
 * write right and no plan to follow gets nothing.
 */
const Component: React.FC<ComponentProps> = ({ objectsFilter, onChange }: ComponentProps) => {
    const navigate = useNavigate();
    const { data: groups } = useQuery({
        queryKey: [CONTROL_PLAN_QUERY_KEY, 'groups'],
        queryFn: ({ signal }) => api<ControlPlanGroup[]>(controlPlanEndpoints.groups, { signal }),
    });

    if (!groups) {
        return null;
    }

    // in the app: the page keeps the objects filter of the query, as the header links do
    const openPlanPage = (event: React.MouseEvent<HTMLAnchorElement>, action: string) => {
        event.preventDefault();
        trackControlPlanEvent(action, 'Carte');
        navigate(`${PLAN_PAGE}${window.location.search}`);
    };

    // one plan per group: several for an agent of several groups
    const plansCount = groups.filter(({ activeControlPlanUuid }) => !!activeControlPlanUuid).length;

    if (plansCount || objectsFilter.controlPlan) {
        const several = plansCount > 1;
        let hint: string;
        if (objectsFilter.controlPlan && objectsFilter.controlPlanUuid) {
            hint = 'Uniquement les parcelles de votre plan';
        } else {
            hint = several
                ? 'Les parcelles de vos plans et les autres objets « À contrôler »'
                : 'Les parcelles de votre plan et les autres objets « À contrôler »';
        }

        return (
            <div className={classes.container}>
                <ToggleSwitch
                    className={clsx('fr-toggle--label-left', classes.toggle)}
                    label={several ? 'Mes plans de contrôle' : 'Mon plan de contrôle'}
                    hint={hint}
                    checked={!!objectsFilter.controlPlan}
                    onChange={onChange}
                />
                {plansCount ? (
                    <a
                        className="fr-link fr-link--sm fr-icon-arrow-right-line fr-link--icon-right"
                        href={PLAN_PAGE}
                        onClick={(event) => openPlanPage(event, 'Plan ouvert depuis les filtres')}
                    >
                        {several ? 'Voir mes plans' : 'Voir mon plan'}
                    </a>
                ) : null}
            </div>
        );
    }

    if (!groups.some(({ canEdit }) => canEdit)) {
        return null;
    }

    return (
        <div className={classes.container}>
            <p className={classes.text}>Identifiez les parcelles à contrôler en priorité sur votre territoire.</p>
            <a
                className="fr-btn fr-btn--icon-left fr-icon-add-line"
                href={PLAN_PAGE}
                onClick={(event) => openPlanPage(event, 'Création ouverte depuis les filtres')}
            >
                Créer mon plan de contrôle
            </a>
        </div>
    );
};

export default Component;
