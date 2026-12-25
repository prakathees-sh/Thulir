import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import NatureBackground from '../backgrounds/NatureBackground.jsx';

export default function EntranceSplash({ onEnter }) {
  const { t } = useTranslation();
  const [isExiting, setIsExiting] = useState(false);

  const enter = () => {
    if (isExiting) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      onEnter();
      return;
    }
    setIsExiting(true);
    window.setTimeout(onEnter, 240);
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') enter();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <main className={`entrance-splash ${isExiting ? 'is-exiting' : ''}`} aria-label={t('appName', 'Thulir')}>
      <NatureBackground variant="cinematic" className="entrance-background" />
      <div className="entrance-content">
        <div className="entrance-brand" aria-label={t('appName', 'Thulir')}>
          <span className="entrance-sprout" aria-hidden="true">✳</span>
          <span className="entrance-wordmark">Thulir</span>
        </div>
        <h1 className="entrance-headline">
          {t('entrance.headline', 'A cleaner tomorrow starts with us.')}
        </h1>
        <p className="entrance-subtitle">{t('entrance.supporting', 'One community. One greener future.')}</p>
        <button className="entrance-button" type="button" onClick={enter} disabled={isExiting}>
          {t('entrance.enter', "Let's clean")}
          <span className="entrance-together">{t('entrance.together', 'TOGETHER')}</span>
          <span className="entrance-arrow" aria-hidden="true">↗</span>
        </button>
      </div>
      <button className="entrance-skip" type="button" onClick={enter} disabled={isExiting}>
        {t('entrance.skip', 'Skip intro')} <span aria-hidden="true">Esc</span>
      </button>
    </main>
  );
}
