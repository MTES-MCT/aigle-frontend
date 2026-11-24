import { DetectionTypeOverlapReport } from '@/models/detection-type-overlap-report';
import { formatDateOnly } from '@/utils/format';

const RATE_FORMATTER = new Intl.NumberFormat('fr-FR', {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

export const formatRate = (rate: number) => RATE_FORMATTER.format(rate);

export const formatOverlapRate = (count: number, total: number) => (total ? formatRate(count / total) : '—');

export const formatReportTileSets = (report: DetectionTypeOverlapReport) =>
    report.tileSets.map((tileSet) => formatDateOnly(tileSet.date, 'yyyy')).join(', ');
