import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '../../i18n/index.js';

export default function LanguageSelector({ variant = 'light', className = '' }) {
  const { i18n, t } = useTranslation();
  const currentLang = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];

  const handleChange = (event) => {
    const nextLang = event.target.value;
    i18n.changeLanguage(nextLang);
    try {
      window.localStorage.setItem('thulir_lang', nextLang);
    } catch {
      // Ignore storage errors
    }
    document.documentElement.lang = nextLang;
  };

  const isGlass = variant === 'glass';
  const isDark = variant === 'dark';

  return (
    <label
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
        isGlass
          ? 'border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20'
          : isDark
            ? 'border-white/15 bg-white/5 text-mint-100 hover:bg-white/10'
            : 'border-border-default bg-surface text-charcoal-700 hover:border-emerald-600'
      } ${className}`}
    >
      <Globe
        className={`h-3.5 w-3.5 shrink-0 ${isGlass || isDark ? 'text-mint-100' : 'text-emerald-600'}`}
        aria-hidden="true"
      />
      <span className="sr-only">{t('language.label')}</span>
      <select
        aria-label={t('language.label')}
        value={currentLang}
        onChange={handleChange}
        className={`cursor-pointer bg-transparent text-xs font-medium focus:outline-none ${
          isGlass ? 'text-white [&>option]:text-charcoal-900' : isDark ? 'text-white [&>option]:text-charcoal-900' : 'text-charcoal-900'
        }`}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeLabel}
          </option>
        ))}
      </select>
    </label>
  );
}
