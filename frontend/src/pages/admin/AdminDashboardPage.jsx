import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Truck,
  Users,
} from 'lucide-react';
import { CardSkeleton } from '../../components/ui/Skeleton.jsx';
import {
  formatPriorityLabel,
  formatReportStatus,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../../config/navigation.js';
import { fetchAdminDashboard, fetchAdminPendingRewardReviews, reviewAdminRewardEvent } from '../../services/api.js';
import dashboardForest from '../../assets/hero-forest.webp';
import { DEMO_ADMIN_DASHBOARD, DEMO_PENDING_REWARDS } from '../../services/demoData.js';

const formatDate = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const AVAILABILITY_CLASSES = {
  available: 'bg-brand-50 text-brand-700 ring-brand-100',
  busy: 'bg-amber-50 text-amber-800 ring-amber-200',
  high_load: 'bg-red-50 text-red-800 ring-red-200',
};

export default function AdminDashboardPage({ user, onOpenReport, onSelectNav, demoMode = false }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingRewards, setPendingRewards] = useState([]);
  const [rewardNote, setRewardNote] = useState('');
  const [rewardError, setRewardError] = useState('');

  const loadDashboard = useCallback(async (signal) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchAdminDashboard(signal);
      setData(result);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || t('admin.dashboardLoadError'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (demoMode) {
      setData(DEMO_ADMIN_DASHBOARD);
      setPendingRewards(DEMO_PENDING_REWARDS);
      setIsLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard, demoMode]);

  useEffect(() => {
    if (demoMode) return undefined;
    const controller = new AbortController();
    fetchAdminPendingRewardReviews(controller.signal)
      .then((result) => setPendingRewards(result.events || []))
      .catch((err) => { if (err.name !== 'AbortError') setRewardError(err.message || t('admin.rewardReviewLoadError')); });
    return () => controller.abort();
  }, [t, demoMode]);

  const reviewReward = async (eventId, action) => {
    if (demoMode) return;
    setRewardError('');
    try {
      await reviewAdminRewardEvent(eventId, action, rewardNote.trim());
      setPendingRewards((current) => current.filter((event) => event.id !== eventId));
      setRewardNote('');
    } catch (err) {
      setRewardError(err.message || t('admin.rewardReviewLoadError'));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" />
        <CardSkeleton count={2} className="grid grid-cols-1 gap-5 lg:grid-cols-2" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => loadDashboard()}
          className="mt-3 font-medium underline underline-offset-4 hover:text-red-900"
        >
          {t('common.tryAgain')}
        </button>
      </div>
    );
  }

  const summary = data?.summary || {
    totalReports: 0,
    awaitingReview: 0,
    assignedReports: 0,
    resolvedReports: 0,
  };
  const recentReports = data?.recentReports || [];
  const highPriorityReports = data?.highPriorityReports || [];
  const awaitingAssignmentReports = data?.awaitingAssignmentReports || [];
  const collectors = data?.collectors || [];

  const cards = [
    {
      label: t('admin.totalReportsCard'),
      value: summary.totalReports,
      icon: ClipboardList,
      hint: t('admin.highCriticalOpen', { count: summary.highPriorityCount || 0 }),
    },
    {
      label: t('admin.awaitingReviewCard'),
      value: summary.awaitingReview,
      icon: Clock,
      hint: t('admin.verifiedUnassigned', { count: summary.verifiedAwaitingAssignment || 0 }),
    },
    {
      label: t('admin.assignedReportsCard'),
      value: summary.assignedReports,
      icon: Truck,
      hint: t('admin.assignedToCollectors'),
    },
    {
      label: t('admin.resolvedReportsCard'),
      value: summary.resolvedReports,
      icon: CheckCircle2,
      hint: t('admin.rejectedCount', { count: summary.rejectedReports || 0 }),
    },
  ];
  const iconSurfaces = [
    'bg-emerald-50 text-emerald-700',
    'bg-amber-50 text-amber-800',
    'bg-sky-50 text-sky-800',
    'bg-mint-50 text-brand-700',
  ];

  return (
    <div className="admin-dashboard space-y-6">
      {/* Header */}
      <div className="admin-dashboard-header flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end" style={{ '--admin-dashboard-image': `url(${dashboardForest})` }}>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-charcoal-900">
            {t('admin.welcome', { name: user.fullName })}
          </h2>
          <p className="mt-1 text-sm text-charcoal-500">
            {t('admin.dashboardSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!demoMode && <button
            type="button"
            onClick={() => onSelectNav('admin-analytics')}
            className="rounded-md border border-border-default bg-white px-3.5 py-2 text-sm font-medium text-charcoal-700 transition-colors hover:border-brand-700 hover:text-brand-700"
          >
            {t('admin.viewAnalytics')}
          </button>}
          <button
            type="button"
            onClick={() => onSelectNav('admin-map')}
            className="rounded-md border border-border-default bg-white px-3.5 py-2 text-sm font-medium text-charcoal-700 transition-colors hover:border-brand-700 hover:text-brand-700"
          >
            {t('admin.openReportMap')}
          </button>
          <button
            type="button"
            onClick={() => onSelectNav('admin-reports')}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-800"
          >
            <span>{t('admin.manageReports')}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="admin-dashboard-stats grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => {
          const Icon = card.icon;
          return (
            <button
              type="button"
              onClick={() => onSelectNav(index === 1 ? 'admin-reports' : index === 2 ? 'admin-assignments' : 'admin-reports')}
              key={card.label}
              className="admin-stat-card rounded-card border border-border-subtle bg-white p-5 text-left shadow-card transition-shadow hover:shadow-card-hover"
            >
              <div className="flex items-center justify-between">
                <p className="min-w-0 pr-2 text-xs font-medium leading-5 text-charcoal-500">{card.label}</p>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconSurfaces[index]}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-charcoal-900">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-charcoal-400">{card.hint}</p>
            </button>
          );
        })}
      </div>

      <section className="admin-facility-card rounded-card border border-border-subtle bg-white p-5 shadow-card">
        <h3 className="text-sm font-semibold text-charcoal-900">{t('facilities.operationsSummary', 'Facility operations')}</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <p>{t('facilities.availableFacilities', 'Available')}: <strong>{data?.facilityOperations?.available ?? 0}</strong></p>
          <p>{t('facilities.temporarilyClosedFacilities', 'Temporarily closed')}: <strong>{data?.facilityOperations?.temporarilyClosed ?? 0}</strong></p>
          <p>{t('facilities.unknownOrLimitedCapacity', 'Unknown / limited capacity')}: <strong>{(data?.facilityOperations?.unknownCapacity ?? 0) + (data?.facilityOperations?.unknownAvailability ?? 0) + (data?.facilityOperations?.limitedCapacity ?? 0)}</strong></p>
          <p>{t('facilities.pendingReceiptConfirmations', 'Pending receipt confirmations')}: <strong>{data?.pendingReceiptConfirmations ?? 0}</strong></p>
        </div>
        <p className="mt-2 text-xs text-charcoal-500">{t('facilities.receivedAndProcessed', 'Received')}: {data?.receiptQuantities?.receivedKg == null ? t('facilities.quantityNotRecorded', 'quantity not recorded') : `${data.receiptQuantities.receivedKg} kg`} · {t('facilities.processed', 'Processed')}: {data?.receiptQuantities?.processedKg == null ? t('facilities.quantityNotRecorded', 'quantity not recorded') : `${data.receiptQuantities.processedKg} kg`}</p>
      </section>

      <section className="admin-rewards-card rounded-card border border-border-subtle bg-white p-5 shadow-card">
        <h3 className="text-sm font-semibold text-charcoal-900">{t('admin.pendingRewardReviews')}</h3>
        <p className="mt-1 text-xs text-charcoal-500">{t('admin.cameraRewardReviewHint')}</p>
        {demoMode && <span className="mb-3 inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">Demo Mode · local sample data</span>}
        {rewardError && <p role="alert" className="mt-3 text-xs text-red-700">{rewardError}</p>}
        {!demoMode && <label className="mt-3 block text-xs text-charcoal-600">
          {t('admin.rewardReviewNote')}
          <textarea value={rewardNote} onChange={(event) => setRewardNote(event.target.value)} rows={2} className="mt-1 block w-full rounded-md border border-border-default p-2 text-sm" />
        </label>}
        {pendingRewards.length === 0 ? <p className="py-4 text-sm text-charcoal-500">{t('admin.noPendingRewardReviews')}</p> : <div className="mt-3 divide-y divide-border-subtle">
          {pendingRewards.map((event) => <div key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="text-sm font-medium text-charcoal-900">{event.category} · {event.source.replaceAll('_', ' ')}</p><p className="text-xs text-charcoal-500">{formatDate(event.created_at)} · {event.report_id ? `Report #${event.report_id}` : t('admin.cameraEstimateNoReport')}</p></div>
            {!demoMode && <div className="flex gap-2"><button type="button" disabled={rewardNote.trim().length < 10} onClick={() => reviewReward(event.id, 'confirm')} className="rounded-md bg-brand-700 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">{t('admin.confirmReward')}</button><button type="button" disabled={rewardNote.trim().length < 5} onClick={() => reviewReward(event.id, 'reject')} className="rounded-md border border-border-default px-3 py-2 text-xs font-medium text-charcoal-700 disabled:opacity-50">{t('admin.rejectReward')}</button></div>}
          </div>)}
        </div>}
      </section>

      {/* Two-column operational lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* High-Priority Reports */}
        <section className="overflow-hidden rounded-card border border-border-subtle bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-orange-600" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('admin.highPriorityReports')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectNav('admin-reports')}
              className="text-xs font-medium text-brand-700 hover:text-brand-800"
            >
              {t('common.viewAll')}
            </button>
          </div>

          {highPriorityReports.length === 0 ? (
            <p className="px-5 py-8 text-sm text-charcoal-500">
              {t('admin.noHighPriority')}
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {highPriorityReports.map((report) => (
                <li
                  key={report.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-charcoal-900">
                      #{report.id} · {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                    </p>
                    <p className="mt-0.5 text-xs text-charcoal-500">
                      {t('admin.scoreOutOf100', { score: report.priority.score })} ·{' '}
                      {t(`status.${report.status}`, formatReportStatus(report.status))}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getPriorityBadgeClasses(
                        report.priority.level
                      )}`}
                    >
                      {t(`priority.${report.priority.level}`, formatPriorityLabel(report.priority.level))}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenReport(report.id)}
                      className="text-xs font-medium text-brand-700 hover:text-brand-800"
                    >
                      {t('common.open')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Verified & Awaiting Assignment */}
        <section className="overflow-hidden rounded-card border border-border-subtle bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('admin.reportsAwaitingAssignment')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectNav('admin-assignments')}
              className="text-xs font-medium text-brand-700 hover:text-brand-800"
            >
              {t('nav.assignments')}
            </button>
          </div>

          {awaitingAssignmentReports.length === 0 ? (
            <p className="px-5 py-8 text-sm text-charcoal-500">
              {t('admin.noAwaitingAssignment')}
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {awaitingAssignmentReports.map((report) => (
                <li
                  key={report.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-charcoal-900">
                      #{report.id} · {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                    </p>
                    <p className="mt-0.5 text-xs text-charcoal-500">
                      {t('admin.verifiedSubmittedOn', { date: formatDate(report.createdAt) })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getPriorityBadgeClasses(
                        report.priority.level
                      )}`}
                    >
                      {t(`priority.${report.priority.level}`, formatPriorityLabel(report.priority.level))}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenReport(report.id)}
                      className="text-xs font-medium text-brand-700 hover:text-brand-800"
                    >
                      {t('common.assign')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Citizen Reports */}
      <section className="rounded-lg border border-border-subtle bg-white">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <h3 className="text-sm font-semibold text-charcoal-900">
            {t('admin.recentCitizenReports')}
          </h3>
          <button
            type="button"
            onClick={() => onSelectNav('admin-reports')}
            className="text-xs font-medium text-brand-700 hover:text-brand-800"
          >
            {t('admin.viewAllReports')}
          </button>
        </div>

        {recentReports.length === 0 ? (
          <p className="px-5 py-8 text-sm text-charcoal-500">
            {t('admin.noRecentReports')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-muted/70 text-xs font-medium text-charcoal-500">
                <tr>
                  <th className="px-5 py-3">{t('admin.reportCol')}</th>
                  <th className="px-5 py-3">{t('common.category')}</th>
                  <th className="px-5 py-3">{t('common.submitted')}</th>
                  <th className="px-5 py-3">{t('common.priority')}</th>
                  <th className="px-5 py-3">{t('common.status')}</th>
                  <th className="px-5 py-3 text-right">{t('admin.table.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {recentReports.map((report) => (
                  <tr key={report.id} className="hover:bg-surface-muted/40">
                    <td className="px-5 py-3 font-medium text-charcoal-900">
                      #{report.id}
                    </td>
                    <td className="px-5 py-3 text-charcoal-700">
                      {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                    </td>
                    <td className="px-5 py-3 text-charcoal-500">
                      {formatDate(report.createdAt)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getPriorityBadgeClasses(
                          report.priority.level
                        )}`}
                      >
                        {t(`priority.${report.priority.level}`, formatPriorityLabel(report.priority.level))} ({report.priority.score})
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${getStatusBadgeClasses(
                          report.status
                        )}`}
                      >
                        {t(`status.${report.status}`, formatReportStatus(report.status))}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenReport(report.id)}
                        className="text-xs font-medium text-brand-700 hover:text-brand-800"
                      >
                        {t('common.viewDetails')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Collector availability & active workload */}
      <section className="rounded-lg border border-border-subtle bg-white">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-brand-700" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('admin.collectorAvailabilityTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onSelectNav('admin-assignments')}
            className="text-xs font-medium text-brand-700 hover:text-brand-800"
          >
            {t('common.manage')}
          </button>
        </div>

        {collectors.length === 0 ? (
          <p className="px-5 py-8 text-sm text-charcoal-500">
            {t('admin.noActiveCollectors')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {collectors.map((collector) => {
              const availabilityClass =
                AVAILABILITY_CLASSES[collector.availability] || AVAILABILITY_CLASSES.available;
              return (
                <div
                  key={collector.id}
                  className="rounded-md border border-border-subtle bg-surface-muted/50 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-charcoal-900">
                        {collector.fullName}
                      </p>
                      <p className="truncate text-xs text-charcoal-500">{collector.email}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${availabilityClass}`}
                    >
                      {t(`availability.${collector.availability}`, t('availability.available'))}
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-charcoal-700">
                    {t('admin.activeAssignmentsLabel')}{' '}
                    <span className="font-semibold text-charcoal-900">
                      {collector.activeAssignments}
                    </span>
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
