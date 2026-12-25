import { useRef } from 'react';
import { ArrowLeft, LogOut, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Logo from '../components/common/Logo.jsx';
import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import LanguageSelector from '../components/ui/LanguageSelector.jsx';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

const OPS_NAV_KEYS = {
  'admin-accounts': 'adminAccounts.title',
  'admin-overview': 'nav.overview',
  'admin-analytics': 'nav.analytics',
  'admin-rewards': 'rewards.adminTitle',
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

export default function Sidebar({
  navItems,
  workspaceTitle,
  activeId,
  user,
  onSelect,
  onBackToPublic,
  onSignOut,
  mobileOpen,
  onClose,
  collapsed = false,
  onToggleCollapse,
}) {
  const { t } = useTranslation();
  const mobileDialogRef = useRef(null);
  useDialogFocus(mobileOpen, mobileDialogRef, onClose);

  const translatedWorkspace = user?.role === 'admin' ? t('nav.adminWorkspace') : user?.role === 'organization' ? t('nav.organizationWorkspace') : t('nav.collectorWorkspace');

  const sidebarBody = (
    <div className={`thulir-sidebar flex h-full flex-col transition-[width] duration-200 motion-reduce:transition-none ${collapsed ? 'w-64 lg:w-[4.5rem]' : 'w-64'}`}>
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        {(!collapsed || mobileOpen) && <Logo variant="dark" />}
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-mint-100/75 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label={t('common.closeMenu')}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {(!collapsed || mobileOpen) && <div className="px-5 pt-5 pb-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-mint-200/60">
          {translatedWorkspace || workspaceTitle}
        </p>
      </div>}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label={t('common.workspace')}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          const label = t(OPS_NAV_KEYS[item.id] || item.label, item.label);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onClose();
              }}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed && !mobileOpen ? label : undefined}
              className={`thulir-nav-link flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-200 ${collapsed && !mobileOpen ? 'justify-center' : ''} ${
                isActive
                  ? 'bg-emerald-600 font-semibold text-white shadow-sm'
                  : 'text-mint-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-white' : 'text-mint-200/65'
                }`}
              />
              {(!collapsed || mobileOpen) && <span className="min-w-0 break-words">{label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-white/10 p-4">
        <div className={`mb-2 flex items-center gap-2 ${collapsed && !mobileOpen ? 'flex-col' : 'justify-between'}`}>
          <ThemeToggle variant="dark" className={collapsed && !mobileOpen ? 'max-w-10 overflow-hidden px-2 [&>span]:sr-only' : ''} />
          <LanguageSelector variant="dark" className={collapsed && !mobileOpen ? 'max-w-10 overflow-hidden px-2 [&>select]:w-0' : ''} />
        </div>
        {user && (!collapsed || mobileOpen) && (
          <div className="mb-3 rounded-lg bg-white/5 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">
              {user.fullName}
            </p>
            <p className="truncate text-xs text-mint-200/65">{user.email}</p>
          </div>
        )}

        {collapsed && !mobileOpen ? <button type="button" onClick={onToggleCollapse} aria-label={t('nav.expandSidebar')} className="mx-auto flex min-h-10 min-w-10 items-center justify-center rounded-lg hover:bg-white/10"><ArrowLeft className="h-4 w-4 rotate-180" /></button> : <button
          type="button"
          onClick={() => {
            onClose();
            onBackToPublic();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-mint-100/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4 text-mint-200/65" />
          <span>{t('common.publicHomepage')}</span>
        </button>}

        {collapsed && !mobileOpen && <>
          <button type="button" onClick={onBackToPublic} title={t('common.publicHomepage')} aria-label={t('common.publicHomepage')} className="mx-auto flex min-h-10 min-w-10 items-center justify-center rounded-lg text-mint-100/80 hover:bg-white/10 hover:text-white"><ArrowLeft className="h-4 w-4" /></button>
          <button type="button" onClick={onSignOut} title={t('common.signOut')} aria-label={t('common.signOut')} className="mx-auto flex min-h-10 min-w-10 items-center justify-center rounded-lg text-mint-100/80 hover:bg-white/10 hover:text-white"><LogOut className="h-4 w-4" /></button>
        </>}

        {(!collapsed || mobileOpen) && <button
          type="button"
          onClick={() => {
            onClose();
            onSignOut();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-mint-100/80 transition-colors hover:bg-red-500/20 hover:text-red-100"
        >
          <LogOut className="h-4 w-4 text-mint-200/65" />
          <span>{t('common.signOut')}</span>
        </button>}
      </div>
    </div>
  );

  return (
    <>
      <aside className={`hidden shrink-0 lg:fixed lg:inset-y-0 lg:flex lg:flex-col ${collapsed ? 'w-[4.5rem]' : 'w-64'}`}>
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="fixed inset-0 cursor-default bg-forest-950/55" onClick={onClose} aria-label={t('common.closeMenu')} />
          <aside ref={mobileDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={translatedWorkspace} className="thulir-mobile-drawer fixed inset-y-0 left-0 w-64">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
