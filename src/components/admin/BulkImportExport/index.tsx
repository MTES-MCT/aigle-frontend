import { useState } from 'react';

import { useAuth } from '@/store/slices/auth';

import ImportDialog from './ImportDialog';
import { triggerExport } from './triggerExport';
import { BulkConfig } from './types';

interface Props {
    config: BulkConfig;
    exportParams?: object;
}

const BulkImportExportButtons = ({ config, exportParams }: Props) => {
    const { userMe } = useAuth();
    const [opened, setOpened] = useState(false);
    const [exportLoading, setExportLoading] = useState(false);

    if (userMe?.userRole !== 'SUPER_ADMIN') {
        return null;
    }

    // buttons only: they sit in the page's DSFR button group
    return (
        <>
            <button
                type="button"
                className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-download-line"
                disabled={exportLoading}
                aria-busy={exportLoading || undefined}
                onClick={async () => {
                    setExportLoading(true);
                    try {
                        await triggerExport(
                            config.exportEndpoint,
                            `${config.fileBaseName}.csv`,
                            exportParams as Record<string, unknown> | undefined,
                        );
                    } finally {
                        setExportLoading(false);
                    }
                }}
            >
                {exportLoading ? 'Téléchargement…' : 'Télécharger'}
            </button>
            <button
                type="button"
                className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-upload-line"
                onClick={() => setOpened(true)}
            >
                Importer
            </button>
            <ImportDialog config={config} opened={opened} onClose={() => setOpened(false)} />
        </>
    );
};

export default BulkImportExportButtons;
export type { BulkConfig, ColumnSpec } from './types';
