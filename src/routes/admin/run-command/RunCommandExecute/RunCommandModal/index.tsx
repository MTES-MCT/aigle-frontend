import { runCommandEndpoints } from '@/api/endpoints';
import Alert from '@/components/dsfr/Alert';
import Checkbox from '@/components/dsfr/Checkbox';
import Input from '@/components/dsfr/Input';
import Modal from '@/components/dsfr/Modal';
import NumberInput from '@/components/dsfr/NumberInput';
import SegmentedControl from '@/components/dsfr/SegmentedControl';
import Textarea from '@/components/dsfr/Textarea';
import { notify } from '@/components/dsfr/Toaster/notify';
import { CommandParameter, CommandWithParameters } from '@/models/command';
import api, { ApiError } from '@/utils/api';
import { useMutation, UseMutationResult, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import classes from './index.module.scss';

const MULTIPLE_DESCRIPTION = 'Séparer les valeurs par une virgule ","';

type CommandParameterType = string | boolean | number;

interface CommandParamProps {
    parameter: CommandParameter;
    value: CommandParameterType;
    setValue: (value: CommandParameterType) => void;
}

const CommandParam = ({ parameter, value, setValue }: CommandParamProps) => {
    // Repeatable params (even int ones like --ids) are entered as a comma-separated
    // string and split server-side, so a free-text input is needed — a NumberInput
    // would reject "1,2,3".
    if (parameter.type === 'int' && !parameter.multiple) {
        return (
            <NumberInput
                placeholder="123"
                allowDecimal={false}
                value={(value as number | undefined) ?? ''}
                onChange={(value) => setValue(value)}
                label={<code>{parameter.name}</code>}
                withAsterisk={parameter.required}
            />
        );
    }

    if (parameter.type === 'bool') {
        return (
            <Checkbox
                checked={!!value}
                onChange={(checked) => setValue(checked)}
                hint={parameter.multiple ? MULTIPLE_DESCRIPTION : undefined}
                label={<code>{parameter.name}</code>}
                className="fr-mb-3w"
            />
        );
    }

    return (
        <Input
            placeholder="mon texte"
            value={(value as string | undefined) ?? ''}
            onChange={(event) => setValue(event.currentTarget.value)}
            hint={parameter.multiple ? MULTIPLE_DESCRIPTION : undefined}
            label={<code>{parameter.name}</code>}
            withAsterisk={parameter.required}
        />
    );
};
type ParamsValues = Record<string, CommandParameterType>;

const postForm = async (command: string, values: ParamsValues) => {
    await api(runCommandEndpoints.run, {
        method: 'POST',
        body: {
            command,
            args: values,
        },
    });
};

interface ComponentProps {
    isShowed: boolean;
    hide: () => void;
    command?: CommandWithParameters;
    // Pre-fill the form with values from a previous run (used to retry a finished command).
    initialParamsValues?: ParamsValues;
}
const Component: React.FC<ComponentProps> = ({ isShowed, hide, command, initialParamsValues }: ComponentProps) => {
    const [paramsValues, setParamsValues] = useState<ParamsValues>({});
    const [formMode, setFormMode] = useState<'normal' | 'json'>('normal');
    const [jsonValue, setJsonValue] = useState<string>('{}');

    useEffect(() => {
        if (!command) {
            setParamsValues({});
            setJsonValue('{}');
            return;
        }

        const defaultValues = command.parameters.reduce(
            (prev, curr) => ({
                ...prev,
                [curr.name]: curr.default ? curr.default : curr.type === 'bool' ? false : undefined,
            }),
            {},
        );

        const initialValues = initialParamsValues ? { ...defaultValues, ...initialParamsValues } : defaultValues;

        setParamsValues(initialValues);
        setJsonValue(JSON.stringify(initialValues, null, 2));
    }, [command, initialParamsValues]);

    useEffect(() => {
        if (formMode === 'json') {
            setJsonValue(JSON.stringify(paramsValues, null, 2));
        }
    }, [formMode, paramsValues]);

    const handleJsonChange = (value: string) => {
        setJsonValue(value);
        try {
            const parsed = JSON.parse(value);
            setParamsValues(parsed);
        } catch (error) {
            // Keep the invalid JSON in the textarea but don't update paramsValues
        }
    };

    const isValidJson = useMemo(() => {
        try {
            JSON.parse(jsonValue);
            return true;
        } catch {
            return false;
        }
    }, [jsonValue]);
    const paramsValid = useMemo(() => {
        if (!command) {
            return false;
        }

        if (formMode === 'json' && !isValidJson) {
            return false;
        }

        return command.parameters.every((param) => {
            const value = paramsValues[param.name];
            if (param.required && (value === undefined || value === null || value === '')) {
                return false;
            }
            return true;
        });
    }, [paramsValues, command, formMode, isValidJson]);

    const queryClient = useQueryClient();
    const mutation: UseMutationResult<void, ApiError, ParamsValues> = useMutation({
        mutationFn: (values: ParamsValues) => postForm(String(command?.name), values),
        onSuccess: () => {
            notify({
                type: 'success',
                title: 'Commande lancée',
                message: 'Son avancement est visible dans l’onglet Tâches.',
            });
            queryClient.invalidateQueries({ queryKey: [runCommandEndpoints.tasks] });
            hide();
        },
    });

    const handleSubmit = (values: ParamsValues) => {
        mutation.mutate(values);
    };

    // The modal is reused for the next command: an error left in the mutation would be shown there.
    const close = () => {
        mutation.reset();
        hide();
    };

    const pending = mutation.status === 'pending';

    return (
        <Modal
            opened={isShowed}
            onClose={close}
            title={`Exécuter ${command ? command.name : ''}`}
            footer={
                command ? (
                    <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg fr-btns-group--icon-left">
                        <button
                            type="button"
                            className="fr-btn fr-icon-play-line"
                            onClick={() => handleSubmit(paramsValues)}
                            disabled={!paramsValid || pending}
                            aria-busy={pending || undefined}
                        >
                            {pending ? 'Lancement…' : 'Exécuter la commande'}
                        </button>
                        <button type="button" className="fr-btn fr-btn--secondary" onClick={close}>
                            Annuler
                        </button>
                    </div>
                ) : undefined
            }
        >
            {mutation.error ? (
                <Alert type="error" title="La commande n’a pas pu être lancée" role="alert" className="fr-mb-3w">
                    {mutation.error.message}
                </Alert>
            ) : null}

            {command ? (
                <>
                    {command.help ? <p className={`fr-mb-3w ${classes['command-help']}`}>{command.help}</p> : null}

                    <SegmentedControl<'normal' | 'json'>
                        legend="Saisie des paramètres"
                        legendHidden
                        value={formMode}
                        onChange={setFormMode}
                        options={[
                            { label: 'Formulaire', value: 'normal' },
                            { label: 'JSON', value: 'json' },
                        ]}
                        className="fr-mb-3w"
                    />

                    {formMode === 'normal' ? (
                        command.parameters.length ? (
                            command.parameters.map((parameter) => (
                                <CommandParam
                                    key={parameter.name}
                                    parameter={parameter}
                                    value={paramsValues[parameter.name]}
                                    setValue={(value: CommandParameterType) =>
                                        setParamsValues((paramsValues) => ({
                                            ...paramsValues,
                                            [parameter.name]: value,
                                        }))
                                    }
                                />
                            ))
                        ) : (
                            <p className={classes.muted}>Cette commande ne prend aucun paramètre.</p>
                        )
                    ) : (
                        <Textarea
                            label="Paramètres JSON"
                            placeholder="Entrez les paramètres au format JSON"
                            value={jsonValue}
                            onChange={(event) => handleJsonChange(event.currentTarget.value)}
                            error={!isValidJson ? 'JSON invalide' : undefined}
                            rows={10}
                            className={classes.json}
                            spellCheck={false}
                        />
                    )}
                </>
            ) : null}
        </Modal>
    );
};

export default Component;
