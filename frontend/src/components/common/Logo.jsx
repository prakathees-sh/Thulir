import { useTranslation } from 'react-i18next';

export default function Logo({ variant = 'light', className = '' }) {
  const { t } = useTranslation();
  const isDark = variant === 'dark';

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 ${
          isDark
            ? 'bg-emerald-500/20 text-mint-100 ring-1 ring-mint-100/30'
            : 'bg-forest-900 text-mint-100 shadow-xs'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M12 2.8c-2.1-2-5.4-1.2-5.9 1.8-2.9-.2-4.5 2.8-3 5.1-2.3 2-1.3 5.2 1.4 5.8.1 2.9 3.2 4.3 5.5 2.7.7 1.1 1.5 2 2 2.5.6-.6 1.4-1.5 2.1-2.7 2.7 1.5 5.4-.4 5.1-3.2 2.8-1 3.1-4.3.7-5.9 1-2.8-1.2-5.2-4-4.6-.4-2.5-2.1-3.5-3.9-1.5Z"
            fill="currentColor"
          />
          <path
            d="M12 20.4c-.1-4.4.2-8.5.3-12.4M12.1 13.7 8 10.5m4.2 5.6 4-3.3m-4.1 6.2-2.8 2.1m3-.1 2.6 2"
            stroke={isDark ? '#12372A' : '#12372A'}
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span
        className={`font-display text-lg font-bold tracking-tight ${
          isDark ? 'text-white' : 'text-forest-900'
        }`}
      >
        {t('appName', 'Thulir')}
      </span>
    </span>
  );
}
