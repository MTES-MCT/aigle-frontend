import React, { useMemo, useRef, useState } from 'react';

import { userGroupEndpoints, usersEndpoints } from '@/api/endpoints';
import AdminFormActions from '@/components/admin/AdminFormActions';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import {
    trackAdminFormRejectedByClient,
    trackAdminFormRejectedByServer,
    trackAdminUserCreated,
    trackAdminUserUpdated,
} from '@/components/admin/tracking';
import Alert from '@/components/dsfr/Alert';
import Autocomplete from '@/components/dsfr/Autocomplete';
import Checkbox from '@/components/dsfr/Checkbox';
import Input from '@/components/dsfr/Input';
import Loader from '@/components/dsfr/Loader';
import Modal from '@/components/dsfr/Modal';
import PasswordInput from '@/components/dsfr/PasswordInput';
import Select from '@/components/dsfr/Select';
import Table from '@/components/dsfr/Table';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { getLoginMode, useProConnectStatus } from '@/hooks/useProConnectStatus';
import { ObjectType } from '@/models/object-type';
import { SelectOption } from '@/models/ui/select-option';
import { User, UserGroupRight, UserRole, UserUserGroupInput, userGroupRights, userRoles } from '@/models/user';
import { UserGroup, UserGroupDetail } from '@/models/user-group';
import { useAuth } from '@/store/slices/auth';
import api, { ApiError } from '@/utils/api';
import { PASSWORD_MIN_LENGTH, ROLES_NAMES_MAP, USER_GROUP_RIGHTS_NAMES_MAP } from '@/utils/constants';
import { normalizeText } from '@/utils/string';
import { UseFormReturnType, isEmail, isNotEmpty, useForm } from '@mantine/form';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import omit from 'lodash/omit';
import { Link, useParams } from 'react-router-dom';
import classes from './index.module.scss';

const BACK_URL = '/admin/users';

// Users whose email matches one of these names are likely internal (équipe aigle) — prompt to confirm.
const INTERNAL_USER_NAME_HINTS = ['magali', 'tanguy', 'audrey'];

const emailLooksInternal = (email: string): boolean => {
    const emailLower = email.toLowerCase();
    return INTERNAL_USER_NAME_HINTS.some((name) => emailLower.includes(name));
};

// Math.random() est un PRNG non cryptographique dont l'état interne se retrouve à
// partir de quelques sorties : il n'a pas sa place dans la génération du mot de passe
// initial d'un compte, ce formulaire créant aussi des ADMIN et des SUPER_ADMIN.
const generateRandomPassword = (): string => {
    const length = PASSWORD_MIN_LENGTH * 2;

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{}|;:,.<>?';
    const values = crypto.getRandomValues(new Uint32Array(length));
    return Array.from(values, (value) => chars[value % chars.length]).join('');
};

interface FormValues {
    email: string;
    userRole: UserRole;
    password: string;
    isStaff: boolean;
    userUserGroups: UserUserGroupInput[];
}

const FORM_FIELD_NAMES: (keyof FormValues)[] = ['email', 'userRole', 'password', 'isStaff', 'userUserGroups'];

const postForm = (values: FormValues, uuid?: string) => {
    // without one, a new account gets a random password nobody knows (ProConnect required of everyone)
    const values_ = values.password.length === 0 ? omit(values, 'password') : values;
    if (uuid) {
        return api<ObjectType>(usersEndpoints.detail(uuid), { method: 'PATCH', body: values_ });
    }
    return api<ObjectType>(usersEndpoints.create, { method: 'POST', body: values_ });
};

interface RightsFieldProps {
    groupName: string;
    value: UserGroupRight[];
    // a right ticked goes last, as the Mantine multi-select added it: the payload keeps that order
    onChange: (value: UserGroupRight[]) => void;
    disabled: boolean;
    error?: React.ReactNode;
}

// The rights of one group, inline checkboxes (a DSFR fieldset named after the group for screen readers).
const RightsField: React.FC<RightsFieldProps> = ({ groupName, value, onChange, disabled, error }) => (
    <fieldset className={clsx('fr-fieldset', classes.rights, !!error && 'fr-fieldset--error')}>
        <legend className="fr-sr-only">Droits sur le groupe {groupName}</legend>
        {userGroupRights.map((right) => (
            <div key={right} className="fr-fieldset__element fr-fieldset__element--inline">
                <Checkbox
                    size="sm"
                    label={USER_GROUP_RIGHTS_NAMES_MAP[right]}
                    checked={value.includes(right)}
                    disabled={disabled}
                    onChange={(checked) =>
                        onChange(checked ? [...value, right] : value.filter((current) => current !== right))
                    }
                />
            </div>
        ))}
        {disabled ? (
            <p className={clsx('fr-hint-text', classes['rights-hint'])}>Groupe que vous n’administrez pas</p>
        ) : null}
        {error ? (
            <div className={clsx('fr-messages-group', classes['rights-hint'])} aria-live="polite">
                <p className="fr-message fr-message--error">{error}</p>
            </div>
        ) : null}
    </fieldset>
);

interface FormProps {
    uuid?: string;
    initialValues: FormValues;
    // The groups the current user administers: the only ones they can add or change rights in.
    userGroups: UserGroup[];
    // The edited user's own groups, which can include groups the current user does not administer.
    memberUserGroups: UserGroup[];
}

const Form: React.FC<FormProps> = ({ uuid, initialValues, userGroups, memberUserGroups }) => {
    const [error, setError] = useState<ApiError>();
    const { navigate, buildPath } = useFilterNavigation();
    const { userMe } = useAuth();
    const isSuperAdmin = userMe?.userRole === 'SUPER_ADMIN';
    const { data: proConnectStatus } = useProConnectStatus();
    // nobody logs in with a password: none to set
    const passwordUnused = getLoginMode(proConnectStatus) === 'proconnect';
    const passwordUnusedRef = useRef(passwordUnused);
    passwordUnusedRef.current = passwordUnused;

    const [searchGroupValue, setSearchGroupValue] = useState('');
    // Values held while the "mark as internal?" confirmation modal is open.
    const [pendingValues, setPendingValues] = useState<FormValues>();

    // controlled: the DSFR fields take `value` (the requests are the same as in uncontrolled mode)
    const form: UseFormReturnType<FormValues> = useForm({
        initialValues,
        validate: {
            email: isEmail("Le format de l'adresse mail est invalide"),
            userRole: isNotEmpty("Le rôle de l'utilisateur est requis"),
            password: (value) => {
                if ((uuid || passwordUnusedRef.current) && !value.length) {
                    return null;
                }

                if (value.length < PASSWORD_MIN_LENGTH) {
                    return `Le mot de passe doit faire minimum ${PASSWORD_MIN_LENGTH} caractères`;
                }

                return null;
            },
            userUserGroups: {
                userGroupRights: (value) => {
                    if (!value.length) {
                        return 'Le groupe doit être associé à un droit minimum';
                    }

                    return null;
                },
            },
        },
    });

    const mutation: UseMutationResult<ObjectType, ApiError, FormValues> = useMutation({
        mutationFn: (values: FormValues) => postForm(values, uuid),
        onSuccess: (_, values) => {
            form.resetDirty();
            if (uuid) {
                trackAdminUserUpdated(initialValues, values);
            } else {
                trackAdminUserCreated(values);
            }
            navigate(BACK_URL);
        },
        onError: (error) => {
            trackAdminFormRejectedByServer('Utilisateur', error);
            setError(error);
            if (error.body && typeof error.body === 'object') {
                form.setErrors(error.body as Record<string, string>);
            }
        },
    });

    const handleSubmit = (values: FormValues) => {
        // Only a SUPER_ADMIN may mark a user as internal: the API refuses it from an ADMIN.
        if (isSuperAdmin && !values.isStaff && emailLooksInternal(values.email)) {
            setPendingValues(values);
            return;
        }
        mutation.mutate(values);
    };

    const submitAsInternal = () => {
        if (!pendingValues) {
            return;
        }
        form.setFieldValue('isStaff', true); // keep the checkbox in sync with what we submit
        mutation.mutate({ ...pendingValues, isStaff: true });
        setPendingValues(undefined);
    };

    const submitAsIs = () => {
        if (!pendingValues) {
            return;
        }
        mutation.mutate(pendingValues);
        setPendingValues(undefined);
    };

    const label = uuid ? 'Modifier un utilisateur' : 'Ajouter un utilisateur';

    const userGroupsNames = useMemo(
        () => new Map([...memberUserGroups, ...userGroups].map((userGroup) => [userGroup.uuid, userGroup.name])),
        [memberUserGroups, userGroups],
    );
    const administeredUserGroupsUuids = useMemo(
        () => new Set(userGroups.map((userGroup) => userGroup.uuid)),
        [userGroups],
    );
    const userUserGroupsOptions: SelectOption[] = useMemo(() => {
        if (!userGroups) {
            return [];
        }

        const userGoupUuids = form.getValues().userUserGroups.map((userUserGroup) => userUserGroup.userGroupUuid);
        const search = normalizeText(searchGroupValue.trim());

        return userGroups
            .filter((userGroup) => !userGoupUuids.includes(userGroup.uuid))
            .filter((userGroup) => !search || normalizeText(userGroup.name).includes(search))
            .map((userGroup) => ({
                label: userGroup.name,
                value: userGroup.uuid,
            }));
    }, [userGroups, form.getValues().userUserGroups, searchGroupValue]);
    const pending = mutation.status === 'pending';

    return (
        <form
            noValidate
            onSubmit={form.onSubmit(handleSubmit, (errors) => trackAdminFormRejectedByClient('Utilisateur', errors))}
        >
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <Modal
                opened={!!pendingValues}
                onClose={() => setPendingValues(undefined)}
                title="Utilisateur interne ?"
                footer={
                    <ul className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg">
                        <li>
                            <button type="button" className="fr-btn" onClick={submitAsInternal}>
                                Oui, marquer comme interne
                            </button>
                        </li>
                        <li>
                            <button type="button" className="fr-btn fr-btn--secondary" onClick={submitAsIs}>
                                Non
                            </button>
                        </li>
                    </ul>
                }
            >
                <p>L&apos;utilisateur est-il un utilisateur interne (équipe aigle) ?</p>
            </Modal>
            <h1 className="fr-h3 fr-mb-4w">{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}
            <Input
                withAsterisk
                label="Adresse électronique"
                hint="Format attendu : nom@domaine.fr"
                type="email"
                autoComplete="off"
                {...form.getInputProps('email')}
            />
            {passwordUnused ? (
                <p className={clsx('fr-text--sm', classes.mention)}>
                    La connexion à AIGLE se fait avec ProConnect, par cette adresse électronique : pas de mot de passe à
                    définir.
                </p>
            ) : (
                <div className={classes.password}>
                    <PasswordInput
                        label={
                            <>
                                Mot de passe
                                {uuid ? null : <span aria-hidden="true"> *</span>}
                            </>
                        }
                        hint={uuid ? 'Remplir ce champ pour modifier le mot de passe' : undefined}
                        autoComplete="new-password"
                        {...form.getInputProps('password')}
                    />
                    <button
                        type="button"
                        className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-refresh-line"
                        onClick={() => form.setFieldValue('password', generateRandomPassword())}
                    >
                        Générer un mot de passe aléatoire
                    </button>
                </div>
            )}
            {isSuperAdmin ? (
                <Checkbox
                    className="fr-mb-3w"
                    label="Utilisateur interne"
                    checked={form.getValues().isStaff}
                    onChange={(checked) => form.setFieldValue('isStaff', checked)}
                />
            ) : null}
            <Select
                className={classes.role}
                label="Rôle"
                withAsterisk
                disabled={userMe?.userRole === 'ADMIN'}
                options={userRoles.map((role) => ({
                    value: role,
                    label: ROLES_NAMES_MAP[role],
                }))}
                {...form.getInputProps('userRole')}
            />

            <h2 className="fr-h5 fr-mt-5w fr-mb-2w">Groupes</h2>
            <Autocomplete
                label="Ajouter un groupe"
                hint="Le groupe est ajouté avec le droit de lecture"
                placeholder="Rechercher un groupe"
                openOnFocus
                emptyText="Aucun groupe à ajouter"
                options={userUserGroupsOptions}
                onSelect={(option) => {
                    form.setFieldValue('userUserGroups', [
                        ...form.getValues().userUserGroups,
                        { userGroupUuid: option.value, userGroupRights: ['READ'] },
                    ]);
                    setSearchGroupValue('');
                }}
                value={searchGroupValue}
                onChange={setSearchGroupValue}
            />

            <Table caption="Groupes de l'utilisateur" size="sm" className={classes.groups}>
                <thead>
                    <tr>
                        <th scope="col">Groupe de l&apos;utilisateur</th>
                        <th scope="col">Droits</th>
                        <th scope="col" className={classes['action-col']}>
                            <span className="fr-sr-only">Retirer</span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {form.getValues().userUserGroups.map((userUserGroup, index) => {
                        const administered = administeredUserGroupsUuids.has(userUserGroup.userGroupUuid);
                        const groupName = userGroupsNames.get(userUserGroup.userGroupUuid) ?? '';
                        const rightsPath = `userUserGroups.${index}.userGroupRights`;

                        return (
                            <tr key={userUserGroup.userGroupUuid}>
                                <td>{groupName}</td>
                                <td>
                                    <RightsField
                                        groupName={groupName}
                                        value={userUserGroup.userGroupRights}
                                        disabled={!administered}
                                        error={form.errors[rightsPath]}
                                        onChange={(rights) => form.setFieldValue(rightsPath, rights)}
                                    />
                                </td>
                                <td>
                                    <button
                                        type="button"
                                        className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-delete-line"
                                        title={`Retirer l’utilisateur du groupe ${groupName}`}
                                        disabled={!administered}
                                        onClick={() => form.removeListItem('userUserGroups', index)}
                                    >
                                        {`Retirer l’utilisateur du groupe ${groupName}`}
                                    </button>
                                </td>
                            </tr>
                        );
                    })}

                    {form.getValues().userUserGroups.length === 0 ? (
                        <tr>
                            <td className={clsx('empty-results-cell', classes.empty)} colSpan={3}>
                                Cet utilisateur n&apos;appartient à aucun groupe
                            </td>
                        </tr>
                    ) : null}
                </tbody>
            </Table>

            <AdminFormActions>
                <Link
                    className="fr-btn fr-btn--secondary"
                    to={buildPath(BACK_URL)}
                    aria-disabled={pending || undefined}
                >
                    Annuler
                </Link>
                <button
                    disabled={pending}
                    aria-busy={pending || undefined}
                    type="submit"
                    className={clsx('fr-btn fr-btn--icon-left', uuid ? 'fr-icon-save-line' : 'fr-icon-user-add-line')}
                >
                    {pending ? 'Enregistrement…' : label}
                </button>
            </AdminFormActions>
        </form>
    );
};

const EMPTY_FORM_VALUES: FormValues = {
    email: '',
    userRole: 'REGULAR',
    password: '',
    isStaff: false,
    userUserGroups: [],
};

const ComponentInner: React.FC = () => {
    const { uuid } = useParams();

    const fetchData = async () => {
        if (!uuid) {
            return;
        }

        const user = await api<User>(usersEndpoints.detail(uuid));
        return {
            initialValues: {
                ...user,
                password: '',
                userUserGroups: user.userUserGroups.map((userUserGroup) => ({
                    userGroupUuid: userUserGroup.userGroup.uuid,
                    userGroupRights: userUserGroup.userGroupRights,
                })),
            },
            memberUserGroups: user.userUserGroups.map(({ userGroup }) => userGroup),
        };
    };

    const { isLoading, error, data } = useQuery({
        queryKey: [usersEndpoints.detail(String(uuid))],
        enabled: !!uuid,
        queryFn: () => fetchData(),
    });

    const fetchUserGroups = () => api<UserGroupDetail[]>(userGroupEndpoints.list);

    const { data: userGroups, isLoading: userGroupsIsLoading } = useQuery({
        queryKey: [userGroupEndpoints.list],
        queryFn: () => fetchUserGroups(),
    });

    if (isLoading || userGroupsIsLoading) {
        return <Loader block />;
    }

    if (error) {
        return (
            <Alert type="error" title="L’utilisateur n’a pas pu être chargé" role="alert">
                {error.message}
            </Alert>
        );
    }

    return (
        <Form
            uuid={uuid}
            initialValues={data?.initialValues || EMPTY_FORM_VALUES}
            userGroups={userGroups || []}
            memberUserGroups={data?.memberUserGroups || []}
        />
    );
};

const Component: React.FC = () => {
    return (
        <LayoutAdminForm title="Formulaire utilisateur" backText="Liste des utilisateurs" backUrl={BACK_URL}>
            <ComponentInner />
        </LayoutAdminForm>
    );
};

export default Component;
