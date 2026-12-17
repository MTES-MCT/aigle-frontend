import React from 'react';

import { runCommandEndpoints } from '@/api/endpoints';
import DataTable from '@/components/DataTable';
import AdminFilters from '@/components/admin/AdminFilters';
import DateCell from '@/components/admin/DateCell';
import CheckboxGroup from '@/components/dsfr/CheckboxGroup';
import Input from '@/components/dsfr/Input';
import { notify } from '@/components/dsfr/Toaster/notify';
import { useUrlFilter } from '@/hooks/useUrlFilter';
import {
    CommandRun,
    CommandRunOrigin,
    CommandRunStatus,
    commandRunStatuses,
    CommandWithParameters,
} from '@/models/command';
import RunCommandModal from '@/routes/admin/run-command/RunCommandExecute/RunCommandModal';
import api, { ApiError } from '@/utils/api';
import { DEFAULT_DATETIME_FORMAT } from '@/utils/constants';
import { formatDurationMs } from '@/utils/format';
import { useMutation, UseMutationResult, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { format } from 'date-fns';
import { isEqual } from 'lodash';
import classes from './index.module.scss';

interface ArgumentsDisplayProps {
    arguments: CommandRun['arguments'];
}

const ArgumentsDisplay: React.FC<ArgumentsDisplayProps> = ({ arguments: args }) => {
    // arguments can be an empty object (e.g. a CLI run with no args), so guard kwargs/args.
    const kwargs = args?.kwargs ?? {};
    const positionalArgs = args?.args ?? [];
    const hasKwargs = Object.keys(kwargs).length > 0;
    const hasArgs = positionalArgs.length > 0;

    if (!hasKwargs && !hasArgs) {
        return <span className={classes.muted}>Aucun argument</span>;
    }

    return (
        <div className={classes.arguments}>
            {hasKwargs && (
                <div>
                    <p className={classes['arguments-title']}>Arguments nommés :</p>
                    <ul>
                        {Object.entries(kwargs).map(([key, value]) => (
                            <li key={key}>
                                {key}: {String(value)}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {hasArgs && (
                <div>
                    <p className={classes['arguments-title']}>Arguments positionnels :</p>
                    <ul>
                        {positionalArgs.map((arg, index) => (
                            <li key={index}>{String(arg)}</li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

interface StatusBadgeProps {
    status: CommandRunStatus;
}

const COMMAND_RUN_STATUS_CLASSES_MAP: Record<CommandRunStatus, string> = {
    PENDING: 'fr-badge--no-icon fr-badge--blue-cumulus',
    RUNNING: 'fr-badge--info',
    SUCCESS: 'fr-badge--success',
    ERROR: 'fr-badge--error',
    CANCELED: 'fr-badge--no-icon',
};

const COMMAND_RUN_STATUS_NAMES_MAP: Record<CommandRunStatus, string> = {
    PENDING: 'En attente',
    RUNNING: 'En cours',
    SUCCESS: 'Succès',
    ERROR: 'Erreur',
    CANCELED: 'Annulé',
};

const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
    return (
        <p className={clsx('fr-badge fr-badge--sm', COMMAND_RUN_STATUS_CLASSES_MAP[status])}>
            {COMMAND_RUN_STATUS_NAMES_MAP[status]}
        </p>
    );
};

const StatusCell: React.FC<{ item: CommandRun }> = ({ item }) => {
    const { progress } = item;
    const hasProgress = progress !== null && progress.total > 0;
    const percent = hasProgress ? Math.min(100, (progress.current / progress.total) * 100) : 0;

    return (
        <div className={classes.status}>
            <StatusBadge status={item.status} />
            {hasProgress ? (
                <div className={classes.progress}>
                    <progress value={percent} max={100} aria-label="Avancement" />
                    <span className={classes.muted}>
                        {progress.current}/{progress.total} ({percent.toFixed(0)}%)
                    </span>
                </div>
            ) : null}
        </div>
    );
};

const COMMAND_RUN_ORIGIN_NAMES_MAP: Record<CommandRunOrigin, string> = {
    API: 'Interface',
    CLI: 'Serveur',
};

const OriginBadge: React.FC<{ origin: CommandRunOrigin }> = ({ origin }) => (
    <p className={clsx('fr-badge fr-badge--sm fr-badge--no-icon', origin === 'API' && 'fr-badge--blue-ecume')}>
        {COMMAND_RUN_ORIGIN_NAMES_MAP[origin]}
    </p>
);

// run_ended_at is null while a run is active, so the duration ticks against "now" — it
// advances on each table refetch rather than every second, which is precise enough here.
const getDurationMs = (item: CommandRun): number | null => {
    if (!item.run_started_at) {
        return null;
    }
    const end = item.run_ended_at ? new Date(item.run_ended_at) : new Date();
    return end.getTime() - new Date(item.run_started_at).getTime();
};

const DurationDisplay: React.FC<{ item: CommandRun }> = ({ item }) => {
    const durationMs = getDurationMs(item);

    if (durationMs === null) {
        return <span className={classes.muted}>-</span>;
    }

    return <span className={classes.number}>{formatDurationMs(durationMs)}</span>;
};

const ACTIVE_STATUSES: CommandRunStatus[] = ['PENDING', 'RUNNING'];
const INITIAL_REFETCH_INTERVAL_MS = 5000;

const cancelTask = (taskId: string) => api<string>(runCommandEndpoints.cancel(taskId), { method: 'POST' });

interface DataFilter {
    q: string;
    statuses: CommandRunStatus[];
}

const DATA_FILTER_INITIAL_VALUE: DataFilter = {
    q: '',
    statuses: [...commandRunStatuses].sort(),
};

interface CommandRunDetailProps {
    item: CommandRun;
}

const CommandRunDetail: React.FC<CommandRunDetailProps> = ({ item }) => {
    const hasOutput = !!item.output && item.output.trim().length > 0;
    const hasError = !!item.error && item.error.trim().length > 0;

    return (
        <div className={classes['detail-container']}>
            {hasError ? (
                <div>
                    <p className={clsx(classes['detail-title'], classes['detail-title-error'])}>Erreur</p>
                    <pre className={clsx(classes['detail-log'], classes['detail-log-error'])}>
                        <code>{item.error}</code>
                    </pre>
                </div>
            ) : null}
            <div>
                <p className={classes['detail-title']}>Sortie</p>
                {hasOutput ? (
                    <pre className={classes['detail-log']}>
                        <code>{item.output}</code>
                    </pre>
                ) : (
                    <p className={clsx('fr-text--sm fr-mb-0', classes.muted)}>
                        {ACTIVE_STATUSES.includes(item.status)
                            ? 'Les logs apparaîtront quand la tâche commencera.'
                            : 'Aucune sortie.'}
                    </p>
                )}
            </div>
        </div>
    );
};

const Component: React.FC = () => {
    const queryClient = useQueryClient();
    const mutation: UseMutationResult<string, ApiError, string> = useMutation({
        mutationFn: (taskId: string) => cancelTask(taskId),
        onSuccess: () => {
            notify({
                type: 'success',
                title: 'La tâche a été annulée',
                message: 'La tâche a été annulée avec succès.',
            });
            queryClient.invalidateQueries({ queryKey: [runCommandEndpoints.tasks] });
        },
        onError: (error) => {
            notify({
                type: 'error',
                title: "Erreur lors de l'annulation de la tâche",
                message: String(error.body) || "Une erreur est survenue lors de l'annulation de la tâche.",
            });
        },
    });
    const [filter, setFilter] = useUrlFilter(DATA_FILTER_INITIAL_VALUE);

    // Available commands (with their parameter definitions) needed to re-open the launch
    // modal for a retry. Shares the TanStack Query cache with the "Exécuter" tab.
    const { data: commands } = useQuery<CommandWithParameters[]>({
        queryKey: [runCommandEndpoints.list],
        queryFn: () => api<CommandWithParameters[]>(runCommandEndpoints.list),
    });
    const [retryModal, setRetryModal] = React.useState<{
        command: CommandWithParameters;
        initialValues: CommandRun['arguments']['kwargs'];
    }>();

    const handleRetry = (item: CommandRun) => {
        const command = (commands || []).find((command) => command.name === item.command_name);

        if (!command) {
            notify({
                type: 'error',
                title: 'Commande introuvable',
                message: "Cette commande n'est plus disponible et ne peut pas être relancée.",
            });
            return;
        }

        // The API stores arguments keyed by the raw CLI flags ("--table-name"), which match the
        // form's parameter names, so they can pre-fill the modal directly — no re-mapping needed.
        setRetryModal({ command, initialValues: item.arguments.kwargs });
    };

    return (
        <>
            <DataTable<CommandRun, DataFilter>
                endpoint={runCommandEndpoints.tasks}
                showCopyUuidCol
                filter={filter}
                refetchInterval={INITIAL_REFETCH_INTERVAL_MS}
                // sized by content: command names and ids must not break mid-word
                layout="auto"
                caption="Tâches"
                filters={
                    <AdminFilters active={!isEqual(filter, DATA_FILTER_INITIAL_VALUE)}>
                        <Input
                            label="Rechercher une commande"
                            type="search"
                            value={filter.q}
                            onChange={(event) => {
                                const value = event.currentTarget.value;
                                setFilter((filter) => ({
                                    ...filter,
                                    q: value,
                                }));
                            }}
                        />
                        <CheckboxGroup<CommandRunStatus>
                            legend="Statuts"
                            size="sm"
                            value={filter.statuses}
                            options={commandRunStatuses.map((status) => ({
                                value: status,
                                label: COMMAND_RUN_STATUS_NAMES_MAP[status],
                            }))}
                            onChange={(statuses) => {
                                setFilter((filter) => ({
                                    ...filter,
                                    statuses: [...statuses].sort(),
                                }));
                            }}
                        />
                    </AdminFilters>
                }
                tableHeader={[
                    <th scope="col" key="actions" className={classes['actions-col']}>
                        <span className="fr-sr-only">Actions</span>
                    </th>,
                    <th scope="col" key="createdAt">
                        Soumission
                    </th>,
                    <th scope="col" key="origin">
                        Origine
                    </th>,
                    <th scope="col" key="name">
                        Commande
                    </th>,
                    <th scope="col" key="arguments">
                        Arguments
                    </th>,
                    <th scope="col" key="status">
                        Statut
                    </th>,
                    <th scope="col" key="startedAt">
                        Démarrage
                    </th>,
                    <th scope="col" key="duration">
                        Durée
                    </th>,
                    <th scope="col" key="taskId">
                        Task id
                    </th>,
                ]}
                tableBodyRenderFns={[
                    (item: CommandRun) => (
                        <div className={classes['row-actions']}>
                            <button
                                type="button"
                                className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-circle-line"
                                title="Annuler la tâche"
                                disabled={!ACTIVE_STATUSES.includes(item.status)}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    mutation.mutate(item.task_id);
                                }}
                            >
                                Annuler la tâche
                            </button>
                            {!ACTIVE_STATUSES.includes(item.status) ? (
                                <button
                                    type="button"
                                    className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-refresh-line"
                                    title="Relancer la commande"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        handleRetry(item);
                                    }}
                                >
                                    Relancer la commande
                                </button>
                            ) : null}
                        </div>
                    ),
                    (item: CommandRun) => <DateCell date={item.created_at} />,
                    (item: CommandRun) => <OriginBadge origin={item.run_origin} />,
                    (item: CommandRun) => item.command_name,
                    (item: CommandRun) => <ArgumentsDisplay arguments={item.arguments} />,
                    (item: CommandRun) => <StatusCell item={item} />,
                    (item: CommandRun) =>
                        item.run_started_at ? (
                            <span className={classes.number}>
                                {format(item.run_started_at, DEFAULT_DATETIME_FORMAT)}
                            </span>
                        ) : (
                            <span className={classes.muted}>-</span>
                        ),
                    (item: CommandRun) => <DurationDisplay item={item} />,
                    (item: CommandRun) => <span className={classes['task-id']}>{item.task_id}</span>,
                ]}
                getExpandedContent={(item: CommandRun) => <CommandRunDetail item={item} />}
            />

            <RunCommandModal
                isShowed={!!retryModal}
                hide={() => setRetryModal(undefined)}
                command={retryModal?.command}
                initialParamsValues={retryModal?.initialValues}
            />
        </>
    );
};

export default Component;
