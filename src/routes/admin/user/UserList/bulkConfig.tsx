import { usersEndpoints } from '@/api/endpoints';
import { BulkConfig } from '@/components/admin/BulkImportExport';
import CopyButton from '@/components/dsfr/CopyButton';
import Table from '@/components/dsfr/Table';

export const userBulkConfig: BulkConfig = {
    entityLabel: 'utilisateurs',
    fileBaseName: 'utilisateurs-export',
    listEndpoint: usersEndpoints.list,
    exportEndpoint: usersEndpoints.export,
    previewEndpoint: usersEndpoints.bulkImportPreview,
    importEndpoint: usersEndpoints.bulkImport,
    columns: [
        {
            name: 'email',
            label: 'Email',
            description: "Email de l'utilisateur (unique)",
            example: 'jean@exemple.fr',
        },
        {
            name: 'role',
            label: 'Rôle',
            description: 'Rôle: SUPER_ADMIN, ADMIN, REGULAR ou DEACTIVATED',
            example: 'REGULAR',
        },
        {
            name: 'nom du groupe',
            label: 'Groupe',
            description: 'Nom exact du groupe (un seul groupe par utilisateur)',
            example: 'Cabanisation Hérault',
        },
        {
            name: 'droits du groupe',
            label: 'Droits',
            description: '"Ecriture" ou "Lecture"',
            example: 'Ecriture',
        },
    ],
    renderSuccessExtra: (response) => {
        if (!response.created || !response.created.length) {
            return null;
        }
        return (
            <div>
                <p className="fr-text--sm fr-text--bold fr-mb-1w">
                    Mots de passe générés (à transmettre aux utilisateurs) :
                </p>
                <Table caption="Mots de passe générés" size="sm" bordered>
                    <thead>
                        <tr>
                            <th scope="col">Adresse électronique</th>
                            <th scope="col">Mot de passe</th>
                            <th scope="col">
                                <span className="fr-sr-only">Copier</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {response.created.map((c) => (
                            <tr key={c.email}>
                                <td>{c.email}</td>
                                <td>
                                    <code>{c.password}</code>
                                </td>
                                <td>
                                    <CopyButton
                                        value={c.password}
                                        label="le mot de passe"
                                        tooltip="Copier le mot de passe"
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            </div>
        );
    },
};
