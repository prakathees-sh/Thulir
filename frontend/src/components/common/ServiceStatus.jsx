import { useTranslation } from 'react-i18next';

const STATUS_DOT = {
  checking: 'bg-amber-500',
  connected: 'bg-emerald-500',
  offline: 'bg-red-500',
};

export default function ServiceStatus({ status = 'checking', variant = 'light' }) {
  const { t } = useTranslation();
  const dot = STATUS_DOT[status] || STATUS_DOT.checking;
  const label = t(`serviceStatus.${status}`, t('serviceStatus.checking'));

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium ${
        variant === 'dark'
          ? 'bg-white/10 text-mint-100 ring-1 ring-white/15'
          : 'bg-surface-muted text-charcoal-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
