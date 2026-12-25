import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Truck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  formatPriorityLabel,
  formatReportStatus,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../../config/navigation.js';
import { fetchAdminCollectors, fetchAdminReports } from '../../services/api.js';

const AVAILABILITY_CLASSES = {
  available: 'bg-brand-50 text-brand-700 ring-brand-100',
  busy: 'bg-amber-50 text-amber-800 ring-amber-200',
  high_load: 'bg-red-50 text-red-800 ring-red-200',
};

export default function AdminAssignmentsPage({ onOpenReport }) {
  const { t } = useTranslation();
  const [collectors, setCollectors] = useState([]);
  const [awaiting, setAwaiting] = useState([]);
  const [assigned, setAssigned] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async (signal) => {
    setIsLoading(true);
    setError(null);
    try {
      const [collectorsRes, awaitingRes, assignedRes] = await Promise.all([
        fetchAdminCollectors(signal),
        fetchAdminReports(
          { verification: 'verified', status: 'under_review', sort: 'priority_desc' },
          signal
        ),
        fetchAdminReports({ status: 'assigned', sort: 'priority_desc' }, signal),
      ]);
      setCollectors(collectorsRes.collectors || []);
      setAwaiting(awaitingRes.reports || []);
      setAssigned(assignedRes.reports || []);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || t('admin.assignmentsLoadError'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-charcoal-500">
        {t('admin.loadingAssignments')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => loadData()}
          className="mt-3 font-medium underline underline-offset-4"
        >
          {t('common.tryAgain')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-border-subtle pb-5">
        <h2 className="text-2xl font-semibold tracking-tight text-charcoal-900">
          {t('admin.assignmentsPageTitle')}
        </h2>
        <p className="mt-1 text-sm text-charcoal-500">
          {t('admin.assignmentsPageSubtitle')}
        </p>
      </div>

      {/* Collectors */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-brand-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-charcoal-900">
            {t('admin.registeredCollectors')}
          </h3>
        </div>
        {collectors.length === 0 ? (
          <p className="rounded-lg border border-border-subtle bg-surface-muted/60 p-6 text-sm text-charcoal-500">
            {t('admin.noRegisteredCollectors')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {collectors.map((collector) => {
              const availabilityClass =
                AVAILABILITY_CLASSES[collector.availability] || AVAILABILITY_CLASSES.available;
              return (
                <div
                  key={collector.id}
                  className="rounded-lg border border-border-subtle bg-white p-5"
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
                  <p className="mt-4 text-xs text-charcoal-600">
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

      {/* Verified & Awaiting Assignment */}
      <section className="rounded-lg border border-border-subtle bg-white">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-brand-700" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('admin.verifiedAwaitingCount', { count: awaiting.length })}
            </h3>
          </div>
        </div>
        {awaiting.length === 0 ? (
          <p className="px-5 py-8 text-sm text-charcoal-500">
            {t('admin.noVerifiedAwaiting')}
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {awaiting.map((report) => (
              <li
                key={report.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-charcoal-900">
                    #{report.id} · {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                  </p>
                  <p className="mt-0.5 text-xs text-charcoal-500">
                    {t('adminReportDetails.verified')} ·{' '}
                    {t('admin.scoreOutOf100', { score: report.priority.score })}
                  </p>
                </div>
                <div className="flex items-center gap-3">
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
                    className="inline-flex items-center gap-1 rounded-md bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-800"
                  >
                    <span>{t('common.assign')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Currently Assigned */}
      <section className="rounded-lg border border-border-subtle bg-white">
        <div className="border-b border-border-subtle px-5 py-4">
          <h3 className="text-sm font-semibold text-charcoal-900">
            {t('admin.currentlyAssignedCount', { count: assigned.length })}
          </h3>
        </div>
        {assigned.length === 0 ? (
          <p className="px-5 py-8 text-sm text-charcoal-500">
            {t('admin.noCurrentlyAssigned')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-muted/70 text-xs font-medium text-charcoal-500">
                <tr>
                  <th className="px-5 py-3">{t('admin.reportCol')}</th>
                  <th className="px-5 py-3">{t('common.category')}</th>
                  <th className="px-5 py-3">{t('admin.table.collector')}</th>
                  <th className="px-5 py-3">{t('common.priority')}</th>
                  <th className="px-5 py-3">{t('common.status')}</th>
                  <th className="px-5 py-3 text-right">{t('admin.table.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {assigned.map((report) => (
                  <tr key={report.id} className="hover:bg-surface-muted/40">
                    <td className="px-5 py-3 font-medium text-charcoal-900">#{report.id}</td>
                    <td className="px-5 py-3 text-charcoal-700">
                      {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                    </td>
                    <td className="px-5 py-3 text-charcoal-700">
                      {report.assignedCollector?.fullName || '—'}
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
                        {t('admin.manageReassign')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
