import React, { useMemo, useRef, useState } from 'react';

import { userGroupEndpoints, usersEndpoints } from '@/api/endpoints';
import AdminFormError from '@/components/admin/AdminFormError';
import LayoutAdminForm from '@/components/admin/LayoutAdminForm';
import UnsavedChangesGuard from '@/components/admin/UnsavedChangesGuard';
import {
    trackAdminFormRejectedByClient,
    trackAdminFormRejectedByServer,
    trackAdminUserCreated,
    trackAdminUserUpdated,
} from '@/components/admin/tracking';
import ErrorCard from '@/components/ui/ErrorCard';
import Loader from '@/components/ui/Loader';
import SelectItem from '@/components/ui/SelectItem';
import { useFilterNavigation } from '@/hooks/useFilterNavigation';
import { getLoginMode, useProConnectStatus } from '@/hooks/useProConnectStatus';
import { ObjectType } from '@/models/object-type';
import { SelectOption } from '@/models/ui/select-option';
import { User, UserRole, UserUserGroupInput, userGroupRights, userRoles } from '@/models/user';
import { UserGroup, UserGroupDetail } from '@/models/user-group';
import { useAuth } from '@/store/slices/auth';
import api, { ApiError } from '@/utils/api';
import { PASSWORD_MIN_LENGTH, ROLES_NAMES_MAP, USER_GROUP_RIGHTS_NAMES_MAP } from '@/utils/constants';
import {
    ActionIcon,
    Autocomplete,
    Button,
    Checkbox,
    Group,
    Modal,
    MultiSelect,
    PasswordInput,
    Select,
    Table,
    Text,
    TextInput,
} from '@mantine/core';
import { UseFormReturnType, isEmail, isNotEmpty, useForm } from '@mantine/form';
import { IconTrash, IconUserPlus } from '@tabler/icons-react';
import { UseMutationResult, useMutation, useQuery } from '@tanstack/react-query';
import omit from 'lodash/omit';
import { Link, useParams } from 'react-router-dom';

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

    const form: UseFormReturnType<FormValues> = useForm({
        mode: 'uncontrolled',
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

        return userGroups
            .filter((userGroup) => !userGoupUuids.includes(userGroup.uuid))
            .map((userGroup) => ({
                label: userGroup.name,
                value: userGroup.uuid,
            }));
    }, [userGroups, form.getValues().userUserGroups]);

    return (
        <form onSubmit={form.onSubmit(handleSubmit, (errors) => trackAdminFormRejectedByClient('Utilisateur', errors))}>
            <UnsavedChangesGuard isDirty={form.isDirty} />
            <Modal opened={!!pendingValues} onClose={() => setPendingValues(undefined)} title="Utilisateur interne ?">
                <Text>L&apos;utilisateur est-il un utilisateur interne (équipe aigle) ?</Text>
                <Group mt="lg" justify="flex-end">
                    <Button variant="outline" onClick={submitAsIs}>
                        Non
                    </Button>
                    <Button onClick={submitAsInternal}>Oui, marquer comme interne</Button>
                </Group>
            </Modal>
            <h1>{label}</h1>
            {error ? <AdminFormError error={error} fieldNames={FORM_FIELD_NAMES} /> : null}
            <TextInput
                mt="md"
                withAsterisk
                label="Email"
                autoComplete="off"
                placeholder="john.doe@mail.com"
                key={form.key('email')}
                {...form.getInputProps('email')}
            />
            {passwordUnused ? (
                <Text mt="md" size="sm" c="dimmed">
                    La connexion à AIGLE se fait avec ProConnect, par cette adresse électronique : pas de mot de passe à
                    définir.
                </Text>
            ) : (
                <>
                    <PasswordInput
                        mt="md"
                        withAsterisk={!uuid}
                        label="Mot de passe"
                        description={uuid ? 'Remplir ce champ pour modifier le mot de passe' : undefined}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        key={form.key('password')}
                        {...form.getInputProps('password')}
                    />
                    <Button
                        mt="xs"
                        variant="light"
                        onClick={() => form.setFieldValue('password', generateRandomPassword())}
                    >
                        Générer un mot de passe aléatoire
                    </Button>
                </>
            )}
            {isSuperAdmin ? (
                <Checkbox
                    mt="md"
                    label="Utilisateur interne"
                    key={form.key('isStaff')}
                    {...form.getInputProps('isStaff', { type: 'checkbox' })}
                />
            ) : null}
            <Select
                allowDeselect={false}
                label="Rôle"
                withAsterisk
                disabled={userMe?.userRole === 'ADMIN'}
                mt="md"
                data={userRoles.map((role) => ({
                    value: role,
                    label: ROLES_NAMES_MAP[role],
                }))}
                key={form.key('userRole')}
                {...form.getInputProps('userRole')}
            />

            <h2 className="form-sub-title">Groupes</h2>
            <Autocomplete
                mt="md"
                label="Ajouter un groupe"
                placeholder="Rechercher un groupe"
                data={userUserGroupsOptions}
                onOptionSubmit={(value) => {
                    form.setFieldValue('userUserGroups', [
                        ...form.getValues().userUserGroups,
                        { userGroupUuid: value, userGroupRights: ['READ'] },
                    ]);
                    setSearchGroupValue('');
                }}
                value={searchGroupValue}
                onChange={setSearchGroupValue}
            />

            <h3 className="form-sub-sub-title">Groupes de l&apos;utilisateur</h3>
            <Table withRowBorders={false} layout="fixed">
                <Table.Tbody>
                    {form.getValues().userUserGroups.map((userUserGroup, index) => {
                        const administered = administeredUserGroupsUuids.has(userUserGroup.userGroupUuid);

                        return (
                            <Table.Tr key={userUserGroup.userGroupUuid}>
                                <Table.Td>{userGroupsNames.get(userUserGroup.userGroupUuid)}</Table.Td>
                                <Table.Td colSpan={2}>
                                    <Group align="flex-end">
                                        <MultiSelect
                                            flex={1}
                                            mt="md"
                                            label="Droits"
                                            description={administered ? undefined : 'Groupe que vous n’administrez pas'}
                                            disabled={!administered}
                                            placeholder="Lecture, écriture,..."
                                            renderOption={(item) => <SelectItem item={item} />}
                                            data={userGroupRights.map((right) => ({
                                                value: right,
                                                label: USER_GROUP_RIGHTS_NAMES_MAP[right],
                                            }))}
                                            key={form.key(`userUserGroups.${index}.userGroupRights`)}
                                            {...form.getInputProps(`userUserGroups.${index}.userGroupRights`)}
                                        />

                                        <ActionIcon
                                            variant="transparent"
                                            disabled={!administered}
                                            onClick={() => form.removeListItem('userUserGroups', index)}
                                        >
                                            <IconTrash />
                                        </ActionIcon>
                                    </Group>
                                </Table.Td>
                            </Table.Tr>
                        );
                    })}

                    {form.getValues().userUserGroups.length === 0 ? (
                        <Table.Tr>
                            <Table.Td className="empty-results-cell" colSpan={3}>
                                Cet utilisateur n&apos;appartient à acucun groupe
                            </Table.Td>
                        </Table.Tr>
                    ) : null}
                </Table.Tbody>
            </Table>

            <div className="form-actions">
                <Button
                    disabled={mutation.status === 'pending'}
                    type="button"
                    variant="outline"
                    component={Link}
                    to={buildPath(BACK_URL)}
                >
                    Annuler
                </Button>

                <Button
                    disabled={mutation.status === 'pending'}
                    loading={mutation.status === 'pending'}
                    type="submit"
                    leftSection={<IconUserPlus />}
                >
                    {label}
                </Button>
            </div>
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
        return <Loader />;
    }

    if (error) {
        return <ErrorCard>{error.message}</ErrorCard>;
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
