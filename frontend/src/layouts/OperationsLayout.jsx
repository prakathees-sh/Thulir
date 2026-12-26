import { useState } from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ServiceStatus from '../components/common/ServiceStatus.jsx';
import Sidebar from './Sidebar.jsx';
import NatureBackground from '../components/backgrounds/NatureBackground.jsx';

const OPS_NAV_KEYS = {
  'admin-accounts': 'adminAccounts.title',
  'admin-overview': 'nav.overview',
  'admin-analytics': 'nav.analytics',
  'admin-reports': 'nav.reports',
  'admin-map': 'nav.reportMap',
  'admin-assignments': 'nav.assignments',
  'admin-workforce': 'workforce.title',
  'admin-dispatch': 'dispatch.title',
  'admin-facilities': 'nav.facilitiesAdmin',
  'admin-settings': 'nav.account',
  'admin-organizations': 'organizations.title',
  'collector-overview': 'nav.overview',
  'collector-assignments': 'nav.myTasks',
  'collector-account': 'nav.account',
  'organization-requests': 'nav.organizationRequests',
  'organization-account': 'nav.account',
};

export default function OperationsLayout({
  navItems,
  workspaceTitle,
  activeItem,
  user,
  onSelectNav,
  onBackToPublic,
  onSignOut,
  serviceStatus,
  demoMode = false,
  children,
}) {
  const { t } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const activeLabel = t(OPS_NAV_KEYS[activeItem.id] || activeItem.label, activeItem.label);

  return (
    <div className="min-h-screen bg-canvas text-charcoal-900">
      <Sidebar
        navItems={navItems}
        workspaceTitle={workspaceTitle}
        activeId={activeItem.id}
        user={user}
        onSelect={onSelectNav}
        onBackToPublic={onBackToPublic}
        onSignOut={onSignOut}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
      />

      <div className={`flex min-h-screen flex-col transition-[padding] duration-200 motion-reduce:transition-none ${collapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-64'}`}>
        <header className={`thulir-topbar sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border-subtle px-4 sm:px-8 ${['admin-overview', 'admin-workforce', 'collector-overview'].includes(activeItem.id) ? 'ops-header--photo' : ''}`}>
          {['admin-overview', 'admin-workforce', 'collector-overview'].includes(activeItem.id) && <NatureBackground variant="ops-header" />}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="ops-mobile-menu flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control border border-border-default bg-surface text-charcoal-700 hover:bg-surface-muted lg:hidden"
              aria-label={t('common.openMenu')}
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <button type="button" onClick={() => setCollapsed((value) => !value)} className="hidden min-h-10 min-w-10 items-center justify-center rounded-control text-charcoal-600 transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-emerald-600 lg:inline-flex" aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')} title={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}>
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
            <div className="min-w-0">
              <p className="hidden truncate text-[11px] font-semibold uppercase tracking-[.12em] text-charcoal-500 sm:block">{workspaceTitle}</p>
              <h1 className="truncate font-display text-base font-bold text-charcoal-900">{activeLabel}</h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {demoMode ? <span role="status" className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">Demo Mode</span> : <div className="hidden sm:block"><ServiceStatus status={serviceStatus} /></div>}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-8 sm:px-8 sm:py-10 animate-fade-in">
          {demoMode && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900" role="status">Demo Mode · fictional workspace using local sample data only</div>}
          {children}
        </main>
      </div>
    </div>
  );
}
