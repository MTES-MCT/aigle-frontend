import { notify } from '@/components/dsfr/Toaster/notify';
import { ApiError, apiFetchRaw } from '@/utils/api';
import { triggerDownload } from '@/utils/download';

export const triggerExport = async (endpoint: string, fallbackName: string, params?: Record<string, unknown>) => {
    try {
        const response = await apiFetchRaw(endpoint, { method: 'GET', params });
        const blob = await response.blob();
        const disposition = response.headers.get('content-disposition') || '';
        const match = disposition.match(/filename\*?="?([^";]+)"?/i);
        const filename = match ? decodeURIComponent(match[1]) : fallbackName;
        triggerDownload(blob, filename);
    } catch (err) {
        const apiErr = err as ApiError;
        notify({
            type: 'error',
            title: 'Le téléchargement a échoué',
            message: apiErr?.message || "Erreur lors de l'export",
        });
    }
};
