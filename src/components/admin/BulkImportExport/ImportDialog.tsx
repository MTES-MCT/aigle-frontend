import { useState } from 'react';

import { trackAdminImportRejected } from '@/components/admin/tracking';
import Alert from '@/components/dsfr/Alert';
import FileUpload from '@/components/dsfr/FileUpload';
import Loader from '@/components/dsfr/Loader';
import Modal from '@/components/dsfr/Modal';
import Stepper from '@/components/dsfr/Stepper';
import Table from '@/components/dsfr/Table';
import { notify } from '@/components/dsfr/Toaster/notify';
import api, { ApiError } from '@/utils/api';
import { triggerDownload } from '@/utils/download';
import { useQueryClient } from '@tanstack/react-query';
import classes from './ImportDialog.module.scss';

import { BulkConfig, BulkError, BulkImportPreviewResponse, BulkImportResponse } from './types';

const CSV_SEP = ';';
const BOM = '﻿';

interface Props {
    config: BulkConfig;
    opened: boolean;
    onClose: () => void;
}

type Step = 'upload' | 'preview' | 'importing' | 'success';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['text/csv', 'application/vnd.ms-excel'];
const STEPS = ['Format et fichier', 'Aperçu', 'Import'];

// some systems give a .csv no MIME type: its name is enough
const isCsv = (file: File) => ACCEPTED_TYPES.includes(file.type) || file.name.toLowerCase().endsWith('.csv');

const ImportDialog = ({ config, opened, onClose }: Props) => {
    const queryClient = useQueryClient();
    const [step, setStep] = useState<Step>('upload');
    const [file, setFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [previewData, setPreviewData] = useState<BulkImportPreviewResponse | null>(null);
    const [importResponse, setImportResponse] = useState<BulkImportResponse | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const reset = () => {
        setStep('upload');
        setFile(null);
        setUploading(false);
        setPreviewData(null);
        setImportResponse(null);
        setErrorMessage(null);
    };

    const handleClose = () => {
        reset();
        onClose();
    };

    const submitFile = async (selected: File) => {
        setFile(selected);
        setUploading(true);
        setErrorMessage(null);
        try {
            const form = new FormData();
            form.append('file', selected);
            const data = await api<BulkImportPreviewResponse>(config.previewEndpoint, {
                method: 'POST',
                body: form,
            });
            // The preview answers 200 even when rows are refused: they come in its body.
            if (data.errors.length) {
                trackAdminImportRejected(config.entityLabel, 'aperçu', data.errors.length);
            }
            setPreviewData(data);
            setStep('preview');
        } catch (err) {
            const apiErr = err as ApiError<{ errors?: BulkError[] }>;
            const errs = apiErr?.body?.errors;
            if (errs && errs.length) {
                trackAdminImportRejected(config.entityLabel, 'aperçu', errs.length);
                setPreviewData({ rowsCount: 0, preview: [], errors: errs });
                setStep('preview');
            } else {
                trackAdminImportRejected(config.entityLabel, 'erreur technique');
                setErrorMessage(apiErr?.message || 'Erreur lors de la lecture du fichier');
            }
        } finally {
            setUploading(false);
        }
    };

    const runImport = async () => {
        if (!file) return;
        setStep('importing');
        setErrorMessage(null);
        try {
            const form = new FormData();
            form.append('file', file);
            const data = await api<BulkImportResponse>(config.importEndpoint, {
                method: 'POST',
                body: form,
            });
            setImportResponse(data);
            setStep('success');
            notify({
                type: 'success',
                title: 'Import réussi',
                message: `${data.createdCount} ${config.entityLabel} créés`,
            });
            queryClient.invalidateQueries({ queryKey: [config.listEndpoint] });
        } catch (err) {
            const apiErr = err as ApiError<{ errors?: BulkError[] }>;
            const errs = apiErr?.body?.errors;
            if (errs && errs.length) {
                trackAdminImportRejected(config.entityLabel, 'import', errs.length);
                setPreviewData({ rowsCount: 0, preview: [], errors: errs });
            } else {
                trackAdminImportRejected(config.entityLabel, 'erreur technique');
                setErrorMessage(apiErr?.message || "Erreur lors de l'import");
            }
            setStep('preview');
        }
    };

    const downloadTemplate = () => {
        const headers = config.columns.map((col) => col.name).join(CSV_SEP);
        const examples = config.columns.map((col) => col.example ?? '').join(CSV_SEP);
        const content = BOM + headers + '\n' + examples + '\n';
        triggerDownload(new Blob([content], { type: 'text/csv;charset=utf-8' }), `${config.fileBaseName}-template.csv`);
    };

    const stepIndex = step === 'upload' ? 0 : step === 'preview' ? 1 : 2;
    const previewHasErrors = !!previewData && previewData.errors.length > 0;

    const pickFile = (selected: File | null) => {
        if (!selected) {
            return;
        }
        if (!isCsv(selected) || selected.size > MAX_FILE_SIZE) {
            trackAdminImportRejected(config.entityLabel, 'dépôt');
            setErrorMessage('Fichier invalide (CSV requis, taille max 5 Mo)');
            return;
        }
        submitFile(selected);
    };

    return (
        <Modal
            opened={opened}
            onClose={handleClose}
            title={`Importer des ${config.entityLabel}`}
            colClassName="fr-col-12 fr-col-lg-10"
        >
            <Stepper steps={STEPS} currentStep={stepIndex + 1} titleAs="h3" />

            {stepIndex === 0 ? (
                <div className={classes.step}>
                    <p className="fr-text--sm fr-mb-0">
                        Format CSV attendu (séparateur <code>;</code>, listes séparées par <code>|</code>) :
                    </p>
                    <Table caption="Colonnes attendues" size="sm" bordered className={classes.table}>
                        <thead>
                            <tr>
                                <th scope="col">Colonne</th>
                                <th scope="col">Description</th>
                                <th scope="col">Exemple</th>
                            </tr>
                        </thead>
                        <tbody>
                            {config.columns.map((col) => (
                                <tr key={col.name}>
                                    <td>
                                        <strong>{col.name}</strong>
                                    </td>
                                    <td>{col.description}</td>
                                    <td>{col.example ?? ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>

                    <div>
                        <button
                            type="button"
                            className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-download-line"
                            onClick={downloadTemplate}
                        >
                            Télécharger un modèle vide
                        </button>
                    </div>

                    {errorMessage ? (
                        <Alert type="error" small role="alert">
                            {errorMessage}
                        </Alert>
                    ) : null}

                    <FileUpload
                        label="Fichier CSV à importer"
                        hint="Taille maximale : 5 Mo. Format supporté : csv."
                        accept=".csv,text/csv,application/vnd.ms-excel"
                        disabled={uploading}
                        file={file}
                        onFile={pickFile}
                    />
                    {uploading ? <Loader size="sm" labelShown label="Lecture du fichier…" /> : null}
                </div>
            ) : null}

            {stepIndex === 1 ? (
                <div className={classes.step}>
                    {previewHasErrors ? (
                        <>
                            <Alert
                                type="error"
                                titleAs="p"
                                title={`${previewData!.errors.length} erreur${previewData!.errors.length > 1 ? 's' : ''} détectée${previewData!.errors.length > 1 ? 's' : ''}`}
                            >
                                <p>Corrigez le fichier, puis importez-le à nouveau.</p>
                            </Alert>
                            <Table caption="Erreurs du fichier" size="sm" bordered className={classes.table}>
                                <colgroup>
                                    <col className={classes['line-col']} />
                                    <col />
                                </colgroup>
                                <thead>
                                    <tr>
                                        <th scope="col">Ligne</th>
                                        <th scope="col">Erreur</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {previewData!.errors.map((err, i) => (
                                        <tr key={i}>
                                            <td>{err.line ?? '-'}</td>
                                            <td>{err.message}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                            <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-lg">
                                <button type="button" className="fr-btn fr-btn--secondary" onClick={reset}>
                                    Réimporter un fichier
                                </button>
                            </div>
                        </>
                    ) : previewData ? (
                        <>
                            <p className="fr-mb-0">
                                <strong>{previewData.rowsCount}</strong> {config.entityLabel} seront créés
                            </p>
                            <Table caption="Aperçu de l’import" size="sm" bordered className={classes.table}>
                                <thead>
                                    <tr>
                                        {config.columns.map((col) => (
                                            <th scope="col" key={col.name}>
                                                {col.label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {previewData.preview.map((row, i) => (
                                        <tr key={i}>
                                            {config.columns.map((col) => (
                                                <td key={col.name}>{row[col.name] ?? ''}</td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                            {errorMessage ? (
                                <Alert type="error" small role="alert">
                                    {errorMessage}
                                </Alert>
                            ) : null}
                            {/* primary first in the markup, shown on the right */}
                            <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg">
                                <button type="button" className="fr-btn" onClick={runImport}>
                                    Importer
                                </button>
                                <button type="button" className="fr-btn fr-btn--secondary" onClick={reset}>
                                    Annuler
                                </button>
                            </div>
                        </>
                    ) : null}
                </div>
            ) : null}

            {stepIndex === 2 ? (
                <div className={classes.step}>
                    {step === 'importing' ? (
                        <Loader block labelShown label="Import en cours…" />
                    ) : importResponse ? (
                        <>
                            <Alert type="success" titleAs="p" title="Import terminé">
                                <p>
                                    {importResponse.createdCount} {config.entityLabel} créés avec succès
                                </p>
                            </Alert>
                            {config.renderSuccessExtra?.(importResponse)}
                            <div className="fr-btns-group fr-btns-group--right fr-btns-group--inline-lg">
                                <button type="button" className="fr-btn" onClick={handleClose}>
                                    Fermer
                                </button>
                            </div>
                        </>
                    ) : null}
                </div>
            ) : null}
        </Modal>
    );
};

export default ImportDialog;
