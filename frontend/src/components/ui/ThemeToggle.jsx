import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../context/ThemeContext.jsx';

const MODE_ORDER = ['light', 'dark', 'system'];

const MODE_ICONS = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

export default function ThemeToggle({ variant = 'light', className = '' }) {
  const { t } = useTranslation();
  const { themeMode, setThemeMode } = useTheme();

  const Icon = MODE_ICONS[themeMode] || Monitor;
  const currentIndex = MODE_ORDER.indexOf(themeMode);
  const nextMode = MODE_ORDER[(currentIndex + 1) % MODE_ORDER.length];

  const isGlass = variant === 'glass';
  const isDark = variant === 'dark';
  const currentLabel = t(`theme.${themeMode}`, themeMode);
  const nextLabel = t(`theme.${nextMode}`, nextMode);

  return (
    <button
      type="button"
      onClick={() => setThemeMode(nextMode)}
      title={`${t('theme.label')}: ${currentLabel} → ${nextLabel}`}
      aria-label={`${t('theme.label')}: ${currentLabel}`}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        isGlass
          ? 'border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20'
          : isDark
            ? 'border-white/15 bg-white/5 text-mint-100 hover:bg-white/10 hover:text-white'
            : 'border-border-default bg-surface text-charcoal-700 hover:border-emerald-600 hover:text-forest-900'
      } ${className}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${isGlass || isDark ? 'text-mint-200' : 'text-emerald-600'}`}
        aria-hidden="true"
      />
      <span>{currentLabel}</span>
    </button>
  );
}
