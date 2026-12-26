import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Logo from '../components/common/Logo.jsx';
import ServiceStatus from '../components/common/ServiceStatus.jsx';
import LanguageSelector from '../components/ui/LanguageSelector.jsx';
import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import { CITIZEN_NAV_ITEMS } from '../config/navigation.js';
import NatureBackground from '../components/backgrounds/NatureBackground.jsx';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

const NAV_LABEL_KEYS = {
  home: 'nav.home',
  report: 'nav.report',
  'my-reports': 'nav.myReports',
  rewards: 'nav.rewards',
  companion: 'nav.companion',
  facilities: 'nav.facilities',
};

const LANDING_NAV_ITEMS = [
  { key: 'report', id: 'report', labelKey: 'landing.navReport', fallback: 'Report Waste' },
  { key: 'sites', id: 'facilities', labelKey: 'landing.navSites', fallback: 'Drop-off Sites' },
];

export default function PublicLayout({
  activeId,
  onSelectNav,
  user,
  onOpenLogin,
  onOpenRegister,
  onOpenWorkspace,
  onSignOut,
  serviceStatus,
  demoMode = false,
  children,
}) {
  const { t } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef(null);
  useDialogFocus(mobileMenuOpen, mobileMenuRef, () => setMobileMenuOpen(false));
  const [scrolled, setScrolled] = useState(false);

  const isLanding = activeId === 'home' && user?.role !== 'citizen';
  const isOverHero = isLanding && !scrolled;
  const navItems = isLanding ? LANDING_NAV_ITEMS : CITIZEN_NAV_ITEMS;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelect = (id) => {
    onSelectNav(id);
    setMobileMenuOpen(false);
  };

  const isStaff = user && (user.role === 'admin' || user.role === 'collector');

  const headerClass = isLanding
    ? scrolled
      ? 'fixed inset-x-0 top-0 z-40 border-b border-black/5 bg-[var(--marudham-bg)]/96 shadow-sm transition-all duration-200'
      : 'fixed inset-x-0 top-0 z-40 bg-transparent transition-colors duration-200'
    : 'sticky top-0 z-40 border-b border-border-subtle bg-surface/95 backdrop-blur-md';

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-charcoal-900">
      <header className={headerClass}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Logo variant={isOverHero ? 'dark' : 'light'} />
          </button>

          {/* Desktop nav links */}
          <nav className="hidden items-center gap-6 md:flex" aria-label={t('common.workspace')}>
            {navItems.map((item) => {
              const isActive = item.id === activeId;
              const label = item.labelKey ? t(item.labelKey, item.fallback) : t(NAV_LABEL_KEYS[item.id] || item.label, item.label);
              return (
                <button
                  key={item.key || item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`rounded-md px-1.5 py-1 text-sm transition-colors ${
                    isOverHero
                      ? isActive
                        ? 'font-semibold text-white'
                        : 'font-medium text-white/85 hover:text-white'
                      : isActive
                        ? 'font-semibold text-emerald-700'
                        : 'font-medium text-charcoal-500 hover:text-forest-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="hidden items-center gap-2.5 md:flex">
            <ThemeToggle variant="light" />
            <LanguageSelector variant="light" />

            {user ? (
              <>
                <span
                  className={`max-w-[140px] truncate text-sm font-medium ${
                    isOverHero ? 'text-white' : 'text-charcoal-700'
                  }`}
                >
                  {user.fullName}
                </span>
                {isStaff && (
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      isOverHero
                        ? 'border border-white/35 bg-transparent text-white hover:bg-white/10'
                        : 'border border-border-default bg-white text-forest-900 hover:border-emerald-600'
                    }`}
                  >
                    {t('common.workspace')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className={`text-sm font-medium transition-colors ${
                    isOverHero
                      ? 'text-white/85 hover:text-white'
                      : 'text-charcoal-500 hover:text-charcoal-900'
                  }`}
                >
                  {t('common.signOut')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isOverHero
                      ? 'rounded-control border border-white/50 px-4 text-white hover:bg-white/10'
                      : activeId === 'login'
                        ? 'text-emerald-700'
                        : 'text-charcoal-700 hover:text-forest-900'
                  }`}
                >
                  {t('common.signIn')}
                </button>
                <button
                  type="button"
                  onClick={onOpenRegister}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-all ${
                      isOverHero
                        ? 'bg-[var(--thulir-lime)] text-[var(--thulir-forest-night)] shadow-sm hover:bg-lime-300'
                      : 'bg-forest-900 text-white hover:bg-forest-800'
                  }`}
                >
                  {t('common.register')}
                </button>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle variant="light" className="[&>span]:sr-only" />
            <LanguageSelector variant="light" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className={`rounded-lg p-2 transition-colors ${
                  isOverHero
                    ? 'text-white hover:bg-white/10'
                  : 'text-charcoal-700 hover:bg-surface-muted'
              }`}
              aria-label={mobileMenuOpen ? t('common.closeMenu') : t('common.openMenu')}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" className="fixed inset-0 bg-forest-950/55" onClick={() => setMobileMenuOpen(false)} aria-label={t('common.closeMenu')} />
          <nav
            ref={mobileMenuRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            className="thulir-mobile-drawer fixed inset-y-0 right-0 w-[min(88vw,22rem)] overflow-y-auto px-5 pb-8 pt-5"
            aria-label={t('common.workspace')}
          >
            <div className="mb-5 flex items-center justify-between border-b border-border-subtle pb-4">
              <Logo variant="dark" />
              <div className="flex items-center gap-2"><ThemeToggle variant="light" className="[&>span]:sr-only" /><LanguageSelector variant="light" /><button type="button" onClick={() => setMobileMenuOpen(false)} className="flex min-h-11 min-w-11 items-center justify-center rounded-control hover:bg-surface-muted" aria-label={t('common.closeMenu')}><X className="h-5 w-5" /></button></div>
            </div>
            <div className="flex flex-col gap-2">
              {navItems.map((item) => {
                const isActive = item.id === activeId;
                const label = item.labelKey ? t(item.labelKey, item.fallback) : t(NAV_LABEL_KEYS[item.id] || item.label, item.label);
                return (
                  <button
                    key={item.key || item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`rounded-lg px-2 py-2 text-left text-sm transition-colors ${
                      isLanding
                        ? isActive
                          ? 'bg-marudham-sage/30 font-semibold text-marudham-forest'
                          : 'text-marudham-charcoal hover:bg-marudham-sage/20'
                        : isActive
                          ? 'bg-mint-50 font-semibold text-emerald-700'
                          : 'text-charcoal-700 hover:bg-surface-muted'
                    }`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {label}
                  </button>
                );
              })}

              <div
                className={`mt-2 flex flex-col gap-2 border-t pt-3 ${
                isLanding ? 'border-marudham-forest/15' : 'border-border-subtle'
                }`}
              >
                {user ? (
                  <>
                    <span className="px-2 text-sm font-semibold">{user.fullName}</span>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenWorkspace();
                        }}
                        className={`rounded-lg px-2 py-2 text-left text-sm font-medium ${
                          isLanding ? 'text-marudham-forest' : 'text-emerald-700'
                        }`}
                      >
                        {t('common.openStaffWorkspace')}
                      </button>
                    )}
                    {!isLanding && <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onSignOut();
                      }}
                      className="rounded-lg px-2 py-2 text-left text-sm opacity-85 hover:opacity-100"
                    >
                      {t('common.signOut')}
                    </button>}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenLogin();
                      }}
                      className="rounded-lg px-2 py-2 text-left text-sm font-medium"
                    >
                      {t('common.signIn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenRegister();
                      }}
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-center text-sm font-semibold text-white"
                    >
                      {t('common.register')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </nav>
          </div>
        )}
      </header>

      <main className={`flex-1 ${['login', 'register', 'admin'].includes(activeId) ? 'public-auth-main' : ''}`}>
        {['login', 'register', 'admin'].includes(activeId) && <NatureBackground variant="auth" />}
        {demoMode && <div className="mx-auto mt-4 max-w-7xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 sm:mx-8" role="status">Demo Mode · fictional workspace using local sample data only</div>}
        <div className={['login', 'register', 'admin'].includes(activeId) ? 'public-auth-content' : ''}>{children}</div>
      </main>

      {isLanding && <footer className="border-t border-marudham-forest/10 bg-[var(--marudham-bg)] text-marudham-charcoal/60">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-6 py-5 text-xs sm:flex-row sm:items-center sm:px-8">
          <span>© {new Date().getFullYear()} Thulir · {t('tagline')}</span>
          <a href="#/admin" className="rounded-md px-2 py-2 font-medium text-marudham-forest transition hover:text-marudham-olive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marudham-olive">{t('adminAuth.portal')}</a>
        </div>
      </footer>}
      {!isLanding && <footer className="border-t border-border-subtle bg-forest-950 text-mint-100/80">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 text-sm sm:flex-row sm:items-center sm:px-8">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
            <Logo variant="dark" />
            <span className="text-mint-100/70">{t('tagline')}</span>
          </div>
          <ServiceStatus status={serviceStatus} variant="dark" />
        </div>
      </footer>}
    </div>
  );
}
