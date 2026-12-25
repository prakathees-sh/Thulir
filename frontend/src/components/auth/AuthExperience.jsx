import { Leaf } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function AuthExperience({ children }) {
  const { t } = useTranslation();
  return <section className="auth-experience">
    <div className="auth-story">
      <p className="auth-story-kicker"><Leaf className="h-4 w-4" aria-hidden="true" />{t('landing.badge')}</p>
      <p className="auth-story-title">{t('auth.experienceTitle')}</p>
      <p className="auth-story-copy">{t('auth.experienceDescription')}</p>
    </div>
    <div className="auth-panel-wrap">{children}</div>
  </section>;
}
