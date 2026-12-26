import { Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import Card from '../components/ui/Card.jsx';
import { CardSkeleton, TableSkeleton } from '../components/ui/Skeleton.jsx';

const AdminAssignmentsPage = lazy(() => import('./admin/AdminAssignmentsPage.jsx'));
const AdminDashboardPage = lazy(() => import('./admin/AdminDashboardPage.jsx'));
const AdminFacilitiesPage = lazy(() => import('./admin/AdminFacilitiesPage.jsx'));
const AdminOrganizationsPage = lazy(() => import('./admin/AdminOrganizationsPage.jsx'));
const AdminWorkforcePage = lazy(() => import('./admin/AdminWorkforcePage.jsx'));
const AdminDispatchQueuePage = lazy(() => import('./admin/AdminDispatchQueuePage.jsx'));
const AdminReportDetailsPage = lazy(() => import('./admin/AdminReportDetailsPage.jsx'));
const AdminReportsPage = lazy(() => import('./admin/AdminReportsPage.jsx'));
const CollectorAssignmentsPage = lazy(() => import('./collector/CollectorAssignmentsPage.jsx'));
const CollectorDashboardPage = lazy(() => import('./collector/CollectorDashboardPage.jsx'));
const CollectorTaskDetailsPage = lazy(() => import('./collector/CollectorTaskDetailsPage.jsx'));
const OrganizationRequestsPage = lazy(() => import('./OrganizationRequestsPage.jsx'));

// Lazy-load heavy chart & map modules (Phase E performance)
const AdminAnalyticsPage = lazy(() => import('./admin/AdminAnalyticsPage.jsx'));
const AdminRewardReviewsPage = lazy(() => import('./admin/AdminRewardReviewsPage.jsx'));
const AdminMapPage = lazy(() => import('./admin/AdminMapPage.jsx'));
const AdminAccountsPage = lazy(() => import('./admin/AdminAccountsPage.jsx'));
const DemoAdminSection = lazy(() => import('./admin/DemoAdminSection.jsx'));

export default function StaffWorkspacePage({
  activeItem,
  user,
  demoMode = false,
  onSelectNav,
  selectedAdminReportId,
  onOpenAdminReport,
  onCloseAdminReport,
  selectedCollectorTaskId,
  onOpenCollectorTask,
  onCloseCollectorTask,
  onSignOut,
}) {
  const { t } = useTranslation();

  if (demoMode && user.role === 'admin') {
    return <DemoAdminSection activeId={activeItem.id} user={user} onSignOut={onSignOut} />;
  }

  if (activeItem.isAccount) {
    return (
      <section className="max-w-xl">
        <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
          {t('account.title')}
        </h2>
        <p className="mt-1.5 text-sm text-charcoal-500">
          {t('account.subtitle')}
        </p>

        <Card className="mt-6" padding="p-0">
          <dl className="divide-y divide-border-subtle text-sm">
            <div className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:justify-between">
              <dt className="text-charcoal-500">{t('common.name')}</dt>
              <dd className="font-semibold text-charcoal-900">{user.fullName}</dd>
            </div>
            <div className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:justify-between">
              <dt className="text-charcoal-500">{t('common.email')}</dt>
              <dd className="font-semibold text-charcoal-900">{user.email}</dd>
            </div>
            <div className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:justify-between">
              <dt className="text-charcoal-500">{t('common.role')}</dt>
              <dd className="font-semibold text-emerald-700">
                {t(`roles.${user.role}`, user.role)}
              </dd>
            </div>
          </dl>
        </Card>
      </section>
    );
  }

  // Admin workspace views
  if (user.role === 'admin') {
    if (activeItem.id === 'admin-accounts') return <AdminAccountsPage />;
    if (selectedAdminReportId) {
      return (
        <AdminReportDetailsPage
          reportId={selectedAdminReportId}
          onBack={onCloseAdminReport}
          onOpenReport={onOpenAdminReport}
        />
      );
    }

    if (activeItem.id === 'admin-overview') {
      return (
        <AdminDashboardPage
          user={user}
          onOpenReport={onOpenAdminReport}
          onSelectNav={onSelectNav}
          demoMode={demoMode}
        />
      );
    }

    if (activeItem.id === 'admin-analytics') {
      return (
        <Suspense
          fallback={
            <div className="space-y-6">
              <CardSkeleton count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" />
              <TableSkeleton rows={4} cols={4} />
            </div>
          }
        >
          <AdminAnalyticsPage onOpenReport={onOpenAdminReport} />
        </Suspense>
      );
    }
    if (activeItem.id === 'admin-rewards') return <Suspense fallback={<CardSkeleton count={3} />}><AdminRewardReviewsPage /></Suspense>;

    if (activeItem.id === 'admin-reports') {
      return <AdminReportsPage onOpenReport={onOpenAdminReport} />;
    }

    if (activeItem.id === 'admin-map') {
      return (
        <Suspense
          fallback={
            <Card className="h-[460px] animate-pulse bg-surface-muted/70" />
          }
        >
          <AdminMapPage onOpenReport={onOpenAdminReport} />
        </Suspense>
      );
    }

    if (activeItem.id === 'admin-assignments') {
      return <AdminAssignmentsPage onOpenReport={onOpenAdminReport} />;
    }

    if (activeItem.id === 'admin-facilities') {
      return <AdminFacilitiesPage />;
    }
    if (activeItem.id === 'admin-organizations') return <AdminOrganizationsPage />;
    if (activeItem.id === 'admin-workforce') return <AdminWorkforcePage />;
    if (activeItem.id === 'admin-dispatch') return <AdminDispatchQueuePage onOpenReport={onOpenAdminReport} />;
  }

  // Collector workspace views
  if (user.role === 'organization' && activeItem.id === 'organization-requests') return <OrganizationRequestsPage />;

  // Collector workspace views
  if (user.role === 'collector') {
    if (selectedCollectorTaskId) {
      return (
        <CollectorTaskDetailsPage
          reportId={selectedCollectorTaskId}
          onBack={onCloseCollectorTask}
        />
      );
    }

    if (activeItem.id === 'collector-overview') {
      return (
        <CollectorDashboardPage
          user={user}
          onOpenTask={onOpenCollectorTask}
          onSelectNav={onSelectNav}
        />
      );
    }

    if (activeItem.id === 'collector-assignments') {
      return <CollectorAssignmentsPage onOpenTask={onOpenCollectorTask} />;
    }
  }

  return (
    <section className="max-w-2xl">
      <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
        {activeItem.label}
      </h2>
      <p className="mt-3 text-base leading-relaxed text-charcoal-500">
        {activeItem.description}
      </p>
      {activeItem.note && (
        <p className="mt-8 border-l-2 border-emerald-600 pl-4 text-sm leading-relaxed text-charcoal-700">
          {activeItem.note}
        </p>
      )}
    </section>
  );
}
