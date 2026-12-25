import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge.jsx';
import Card from '../../components/ui/Card.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import {
  PRIORITY_LEVEL_OPTIONS,
  REPORT_STATUS_OPTIONS,
  WASTE_CATEGORIES,
} from '../../config/navigation.js';
import { fetchAdminReports, resolveAssetUrl } from '../../services/api.js';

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

export default function AdminReportsPage({ onOpenReport }) {
  const { t } = useTranslation();
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  const loadReports = useCallback(
    async (signal) => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await fetchAdminReports(
          {
            search,
            status: statusFilter,
            category: categoryFilter,
            priority: priorityFilter,
            sort: sortBy,
          },
          signal
        );
        setReports(result.reports || []);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || t('common.loading'));
      } finally {
        setIsLoading(false);
      }
    },
    [search, statusFilter, categoryFilter, priorityFilter, sortBy, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadReports(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadReports]);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setPriorityFilter('all');
    setSortBy('newest');
  };

  const hasFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    priorityFilter !== 'all' ||
    sortBy !== 'newest';

  return (
    <div className="space-y-6">
      <div className="border-b border-border-subtle pb-5">
        <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
          {t('admin.reportsTitle')}
        </h2>
        <p className="mt-1 text-sm text-charcoal-500">
          {t('admin.reportsSubtitle')}
        </p>
      </div>

      {/* Filters */}
      <Card padding="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-charcoal-400"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchPlaceholder')}
              className="py-2 pl-9"
            />
          </div>

          <Select
            aria-label={t('admin.allStatuses')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="py-2"
          >
            <option value="all">{t('admin.allStatuses')}</option>
            {REPORT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(`status.${opt.value}`, opt.label)}
              </option>
            ))}
          </Select>

          <Select
            aria-label={t('admin.allCategories')}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="py-2"
          >
            <option value="all">{t('admin.allCategories')}</option>
            {WASTE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(`categories.${category}`, category)}
              </option>
            ))}
          </Select>

          <Select
            aria-label={t('admin.allPriorities')}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="py-2"
          >
            <option value="all">{t('admin.allPriorities')}</option>
            {PRIORITY_LEVEL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(`priority.${opt.value}`, opt.label)} ({opt.range})
              </option>
            ))}
          </Select>

          <Select
            aria-label={t('admin.sortNewest')}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="py-2"
          >
            <option value="newest">{t('admin.sortNewest')}</option>
            <option value="oldest">{t('admin.sortOldest')}</option>
            <option value="priority_desc">{t('admin.sortPriorityDesc')}</option>
            <option value="priority_asc">{t('admin.sortPriorityAsc')}</option>
          </Select>
        </div>

        {hasFilters && (
          <div className="mt-3 flex items-center justify-between text-xs text-charcoal-500">
            <span>{t('admin.matchingCount', { count: reports.length })}</span>
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-emerald-700 hover:text-forest-900"
            >
              {t('common.resetFilters')}
            </button>
          </div>
        )}
      </Card>

      {isLoading && <TableSkeleton rows={5} cols={6} />}

      {!isLoading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => loadReports()}
            className="mt-3 font-medium underline underline-offset-4 hover:text-red-900"
          >
            {t('common.tryAgain')}
          </button>
        </div>
      )}

      {!isLoading && !error && reports.length === 0 && (
        <Card className="text-center" padding="px-6 py-14">
          <p className="font-display text-base font-bold text-charcoal-900">
            {t('admin.noReportsTitle')}
          </p>
          <p className="mt-1 text-xs text-charcoal-500">
            {hasFilters ? t('admin.noReportsFiltered') : t('admin.noReportsEmpty')}
          </p>
        </Card>
      )}

      {!isLoading && !error && reports.length > 0 && (
        <Card padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-muted/70 text-xs font-semibold text-charcoal-500">
                <tr>
                  <th className="px-4 py-3">{t('admin.table.reportId')}</th>
                  <th className="px-4 py-3">{t('admin.table.photo')}</th>
                  <th className="px-4 py-3">{t('admin.table.category')}</th>
                  <th className="px-4 py-3">{t('admin.table.location')}</th>
                  <th className="px-4 py-3">{t('admin.table.severity')}</th>
                  <th className="px-4 py-3">{t('admin.table.priority')}</th>
                  <th className="px-4 py-3">{t('admin.table.submitted')}</th>
                  <th className="px-4 py-3">{t('admin.table.status')}</th>
                  <th className="px-4 py-3">{t('admin.table.collector')}</th>
                  <th className="px-4 py-3 text-right">{t('admin.table.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {reports.map((report) => (
                  <tr
                    key={report.id}
                    className="transition-colors hover:bg-mint-50/35"
                  >
                    <td className="px-4 py-3 font-semibold text-charcoal-900">
                      #{report.id}
                    </td>
                    <td className="px-4 py-3">
                      {report.imagePath ? (
                        <img
                          src={resolveAssetUrl(report.imagePath)}
                          alt={`${report.category} report #${report.id}`}
                          className="h-10 w-12 rounded-md border border-border-subtle object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="text-xs text-charcoal-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-charcoal-700">
                      {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                    </td>
                    <td className="px-4 py-3 text-xs text-charcoal-600 whitespace-nowrap">
                      {report.latitude !== undefined && report.longitude !== undefined ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                          {Number(report.latitude).toFixed(4)}, {Number(report.longitude).toFixed(4)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-charcoal-700">
                      {t(`severity.${report.severityLevel || 'unassessed'}`, report.severityLevel || 'Unassessed')}
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge
                        level={report.priority.level}
                        score={report.priority.score}
                        showScore
                      />
                    </td>
                    <td className="px-4 py-3 text-charcoal-500 whitespace-nowrap">
                      {formatDate(report.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={report.status} />
                      {report.verificationStatus === 'verified' && report.status === 'under_review' && (
                        <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                          ✓
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-charcoal-600">
                      {report.assignedCollector ? report.assignedCollector.fullName : '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenReport(report.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-forest-900"
                      >
                        <span>{t('common.viewDetails')}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
