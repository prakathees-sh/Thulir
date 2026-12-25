import { useEffect, useState } from 'react';
import { ArrowLeft, Camera, ExternalLink, Leaf, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { addCompanionReturnTarget, resolveCompanionUrl } from '../services/companionAccess.js';

const configuredUrl = import.meta.env.VITE_AR_COMPANION_URL?.trim() || (import.meta.env.DEV ? `${window.location.protocol}//${window.location.hostname}:5174/` : '');

function getCompanionUrl() {
  // The standalone app has no identity bridge. Production links must be
  // same-origin so its /api requests can use the current Thulir session.
  return resolveCompanionUrl(configuredUrl, window.location, import.meta.env.DEV);
}

export default function CompanionAccessPage({ user, onBackHome }) {
  const { t } = useTranslation();
  const launchUrl = getCompanionUrl();
  const isCitizen = user?.role === 'citizen';
  const [availability, setAvailability] = useState(launchUrl ? 'checking' : 'unavailable');
  useEffect(() => {
    if (!launchUrl) { setAvailability('unavailable'); return undefined; }
    const controller = new AbortController();
    setAvailability('checking');
    fetch(launchUrl, { method: 'HEAD', mode: 'no-cors', cache: 'no-store', signal: controller.signal })
      .then(() => setAvailability('available'))
      .catch((error) => { if (error.name !== 'AbortError') setAvailability('unavailable'); });
    return () => controller.abort();
  }, [launchUrl]);
  const launchHref = launchUrl ? addCompanionReturnTarget(launchUrl, `${window.location.origin}/#/rewards`) : '';
  return <main className="companion-access mx-auto max-w-6xl px-4 py-8 sm:px-7 sm:py-12 lg:px-8" aria-labelledby="companion-access-title">
    <button type="button" onClick={onBackHome} className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-control px-2 text-sm font-semibold text-action-primary hover:bg-surface-muted"><ArrowLeft size={16} aria-hidden="true" />{t('common.publicHomepage')}</button>
    <section className="companion-access-hero"><div className="companion-access-copy"><p className="citizen-card-kicker"><Leaf size={17} aria-hidden="true" />{t('companion.kicker')}</p><h1 id="companion-access-title">{t('companion.title')}</h1><p>{t('companion.description')}</p>
      {launchUrl && isCitizen && availability === 'available' ? <a className="companion-launch-button" href={launchHref}><Camera size={18} aria-hidden="true" />{t('companion.launch')}<ExternalLink size={15} aria-hidden="true" /></a> : <div className="companion-unavailable" role="status"><LockKeyhole size={20} aria-hidden="true" /><div><strong>{availability === 'checking' && isCitizen ? t('companion.checking') : t('companion.unavailable')}</strong><p>{!isCitizen ? t('companion.citizenOnly') : launchUrl && availability === 'unavailable' ? t('companion.notRunning') : t('companion.notConfigured')}</p></div></div>}
      <p className="companion-access-note"><ShieldCheck size={16} aria-hidden="true" />{t('companion.verificationNote')}</p>
      {import.meta.env.DEV && <p className="companion-local-path">{t('companion.localPath')}: <code>http://localhost:5174/</code></p>}
    </div><div className="companion-access-visual" aria-hidden="true"><span className="companion-visual-orbit"/><span className="companion-visual-leaf"><Leaf size={88} strokeWidth={1} /></span><span className="companion-visual-camera"><Camera size={23} /></span></div></section>
  </main>;
}
