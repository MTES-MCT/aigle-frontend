import React from 'react';

import { usePrerequisites } from '@/routes/ControlPlan/prerequisites-query';
import { formatCount, getMapLink, trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import clsx from 'clsx';
import classes from './index.module.scss';

interface ComponentProps {
    userGroupUuid: string;
    className?: string;
}

// The cleaning the plan expects: told, counted, never enforced.
const Component: React.FC<ComponentProps> = ({ userGroupUuid, className }: ComponentProps) => {
    const { data, isLoading, isError } = usePrerequisites(userGroupUuid);

    return (
        <div className={clsx('fr-callout fr-icon-information-line', classes.callout, className)}>
            <h2 className="fr-callout__title">Pour une liste plus fiable, vérifiez d’abord vos détections</h2>
            <p className="fr-callout__text">
                Invalidez les fausses détections et passez en «&nbsp;Suspect&nbsp;» les objets à contrôler. Les objets
                encore «&nbsp;Non vérifié&nbsp;» peuvent tout de même entrer dans le plan.
            </p>
            {isLoading ? <p className={classes.counts}>Décompte des objets à vérifier…</p> : null}
            {isError ? (
                <p className={classes.counts}>Le décompte des objets à vérifier n’a pas pu être chargé.</p>
            ) : null}
            {data ? (
                <ul className={classes.counts}>
                    <li>
                        {data.unverifiedObjectsCount
                            ? `Il reste ${formatCount(data.unverifiedObjectsCount, 'objet')} « Non vérifié » dans vos zones à enjeux.`
                            : 'Aucun objet « Non vérifié » ne reste dans vos zones à enjeux.'}
                    </li>
                    {data.objectsWithoutParcelCount ? (
                        <li>
                            {`${formatCount(data.objectsWithoutParcelCount, 'objet')} sans parcelle associée ne ${
                                data.objectsWithoutParcelCount > 1 ? 'peuvent' : 'peut'
                            } pas entrer dans le plan.`}
                        </li>
                    ) : null}
                </ul>
            ) : null}
            <a
                className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-map-pin-2-line"
                href={getMapLink('VERIFY_AI_DETECTIONS')}
                target="_blank"
                rel="noopener noreferrer"
                title="Vérifier les détections sur la carte - nouvelle fenêtre"
                onClick={() => trackControlPlanEvent('Lien prérequis ouvert')}
            >
                Vérifier les détections sur la carte
            </a>
        </div>
    );
};

export default Component;
