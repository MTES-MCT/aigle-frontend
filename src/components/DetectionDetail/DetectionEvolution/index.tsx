import { DetectionObjectEvolution } from '@/models/detection-object';
import { formatDateOnly } from '@/utils/format';
import { Alert, Badge, Tooltip } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import React from 'react';
import classes from './index.module.scss';

interface ComponentProps {
    evolution: DetectionObjectEvolution | null;
}

/** How the object evolved between the last two millésimes of its commune: new, or gone from the latest one. */
const Component: React.FC<ComponentProps> = ({ evolution }) => {
    if (!evolution || evolution.status === 'KNOWN') {
        return null;
    }

    const latestYear = formatDateOnly(evolution.latestMillesimeDate, 'yyyy');
    const previousYear = formatDateOnly(evolution.previousMillesimeDate, 'yyyy');

    if (evolution.status === 'NEW') {
        return (
            <Tooltip
                label={`Détecté pour la première fois sur le millésime ${latestYear} : rien en ${previousYear} ni avant.`}
                position="bottom-start"
                multiline
                w={260}
            >
                <Badge className={classes.badge} variant="light" radius="sm" size="lg" tabIndex={0}>
                    Nouveau en {latestYear}
                </Badge>
            </Tooltip>
        );
    }

    return (
        <Alert
            variant="light"
            color="gray"
            icon={<IconHistory />}
            title={`Objet disparu en ${latestYear}`}
            classNames={{ title: classes['alert-title'], message: classes['alert-message'] }}
        >
            Il n’est plus détecté sur le millésime {latestYear}. La carte le montre hachuré, d’après sa dernière
            détection, en {previousYear}.
        </Alert>
    );
};

export default Component;
