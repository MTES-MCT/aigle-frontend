import { runCommandEndpoints } from '@/api/endpoints';
import AdminFilters from '@/components/admin/AdminFilters';
import Accordion from '@/components/dsfr/Accordion';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import Table from '@/components/dsfr/Table';
import OptionalText from '@/components/ui/OptionalText';
import { CommandWithParameters } from '@/models/command';
import api from '@/utils/api';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import React, { useMemo, useState } from 'react';
import classes from './index.module.scss';
import RunCommandModal from './RunCommandModal';

const fetchCommands = (): Promise<CommandWithParameters[]> => api<CommandWithParameters[]>(runCommandEndpoints.list);

const CommandParameters: React.FC<{ parameters: CommandWithParameters['parameters'] }> = ({ parameters }) => {
    const defaultValueColDisplayed = useMemo(() => parameters.some((param) => param.default), [parameters]);

    if (!parameters.length) {
        return <p className={clsx('fr-text--sm fr-mb-0', classes.muted)}>Aucun paramètre</p>;
    }

    return (
        <Table caption="Paramètres" size="sm" bordered className={classes.parameters}>
            <thead>
                <tr>
                    <th scope="col">Nom</th>
                    <th scope="col">Type</th>
                    {defaultValueColDisplayed ? <th scope="col">Valeur par défaut</th> : null}
                </tr>
            </thead>

            <tbody>
                {parameters.map((param) => (
                    <tr key={param.name}>
                        <td>
                            <code>{param.name}</code>
                        </td>
                        <td>
                            {param.type}{' '}
                            {param.required ? <span className={classes['param-info']}>(requis)</span> : null}
                            {param.multiple ? <span className={classes['param-info']}> - multiple</span> : null}
                        </td>
                        {defaultValueColDisplayed ? (
                            <td>
                                <OptionalText text={param.default} emptyText="Aucun" />
                            </td>
                        ) : null}
                    </tr>
                ))}
            </tbody>
        </Table>
    );
};

interface CommandProps {
    command: CommandWithParameters;
    expanded: boolean;
    onToggle: (expanded: boolean) => void;
    onRunCommandClicked: () => void;
}

const Command: React.FC<CommandProps> = ({ command, expanded, onToggle, onRunCommandClicked }) => {
    return (
        <li className={classes.command}>
            <button
                type="button"
                className={clsx('fr-btn fr-btn--sm fr-btn--secondary fr-icon-play-line', classes.run)}
                title={`Lancer ${command.name}`}
                onClick={onRunCommandClicked}
            >
                {`Lancer ${command.name}`}
            </button>
            <Accordion title={command.name} titleAs="h2" expanded={expanded} onToggle={onToggle}>
                {command.help ? <p className={classes['command-help']}>{command.help}</p> : null}
                <h3 className="fr-text--md fr-text--bold fr-mb-1w">Paramètres</h3>
                <CommandParameters parameters={command.parameters} />
            </Accordion>
        </li>
    );
};

const Component: React.FC = () => {
    const [commandModalShowed, setCommandModalShowed] = useState<CommandWithParameters>();
    const [search, setSearch] = useState('');
    // one command opened at a time, as before
    const [expandedCommand, setExpandedCommand] = useState<string | null>(null);

    const { data: commands, isLoading } = useQuery<CommandWithParameters[]>({
        queryKey: [runCommandEndpoints.list],
        queryFn: () => fetchCommands(),
    });

    const filteredCommands = useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) {
            return commands ?? [];
        }

        return (commands ?? []).filter(
            (command) =>
                command.name.toLowerCase().includes(query) || (command.help ?? '').toLowerCase().includes(query),
        );
    }, [commands, search]);

    return (
        <>
            {isLoading || !commands ? (
                <Loader block />
            ) : (
                <>
                    <AdminFilters active={!!search.trim()}>
                        <Input
                            label="Rechercher une commande"
                            hint="Sur son nom ou sa description"
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.currentTarget.value)}
                        />
                    </AdminFilters>
                    {filteredCommands.length ? (
                        <ul className={clsx('fr-accordions-group', classes.commands)}>
                            {filteredCommands.map((command) => (
                                <Command
                                    key={command.name}
                                    command={command}
                                    expanded={expandedCommand === command.name}
                                    onToggle={(expanded) => setExpandedCommand(expanded ? command.name : null)}
                                    onRunCommandClicked={() => setCommandModalShowed(command)}
                                />
                            ))}
                        </ul>
                    ) : (
                        <p className={classes.muted}>Aucune commande ne correspond à la recherche.</p>
                    )}
                </>
            )}

            <RunCommandModal
                isShowed={!!commandModalShowed}
                hide={() => setCommandModalShowed(undefined)}
                command={commandModalShowed}
            />
        </>
    );
};

export default Component;
