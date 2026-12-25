import { useTranslation } from 'react-i18next';
import {
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../../config/navigation.js';

export function StatusBadge({ status, className = '' }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${getStatusBadgeClasses(
        status
      )} ${className}`}
    >
      {t(`status.${status}`, status)}
    </span>
  );
}

export function PriorityBadge({ level, score, showScore = false, className = '' }) {
  const { t } = useTranslation();
  const safeLevel = level || 'low';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${getPriorityBadgeClasses(
        safeLevel
      )} ${className}`}
    >
      <span>{t(`priority.${safeLevel}`, safeLevel)}</span>
      {showScore && score !== undefined && score !== null && <span>({score})</span>}
    </span>
  );
}
