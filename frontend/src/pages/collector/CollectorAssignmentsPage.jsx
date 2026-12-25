import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Calendar, MapPin, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge.jsx';
import Card from '../../components/ui/Card.jsx';
import { CardSkeleton } from '../../components/ui/Skeleton.jsx';
import { fetchCollectorAssignments, resolveAssetUrl } from '../../services/api.js';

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

export default function CollectorAssignmentsPage({ onOpenTask }) {
  const { t } = useTranslation();
  const [assignments, setAssignments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAssignments = useCallback(async (signal) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchCollectorAssignments(signal);
      setAssignments(result.assignments || []);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || t('common.loading'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    loadAssignments(controller.signal);
    return () => controller.abort();
  }, [loadAssignments]);

  return (
    <div className="space-y-6">
      <div className="border-b border-border-subtle pb-5">
        <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
          {t('collector.myTasksTitle')}
        </h2>
        <p className="mt-1 text-sm text-charcoal-500">
          {t('collector.myTasksSubtitle')}
        </p>
      </div>

      {isLoading && (
        <CardSkeleton count={4} className="grid grid-cols-1 gap-5 md:grid-cols-2" />
      )}

      {!isLoading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => loadAssignments()}
            className="mt-3 font-medium underline underline-offset-4"
          >
            {t('common.tryAgain')}
          </button>
        </div>
      )}

      {!isLoading && !error && assignments.length === 0 && (
        <Card className="text-center" padding="px-6 py-14">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-mint-100/70 text-emerald-700">
            <Truck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-base font-bold text-charcoal-900">
            {t('collector.noTasksTitle')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-charcoal-500">
            {t('collector.noTasksSubtitle')}
          </p>
        </Card>
      )}

      {!isLoading && !error && assignments.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {assignments.map((item) => (
            <Card
              key={item.id}
              as="article"
              hover
              padding="p-0"
              className="flex flex-col overflow-hidden"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-surface-muted">
                <img
                  src={resolveAssetUrl(item.imagePath)}
                  alt={`${item.category} report #${item.id}`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-charcoal-700">
                    {t('myReports.reportNumber', { id: item.id })}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <PriorityBadge level={item.priorityLevel} score={item.priorityScore} showScore />
                    <StatusBadge status={item.status} />
                  </div>
                </div>

                <h3 className="mt-2.5 font-display text-base font-bold text-charcoal-900">
                  {(item.issueCategory ? t(`issueCategories.${item.issueCategory}`, item.issueCategory) : t(`categories.${item.category}`, item.category))}
                </h3>

                {item.recollectionReason && item.status === 'assigned' && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                    {t('collector.recollectionBanner', { reason: item.recollectionReason })}
                  </p>
                )}

                <div className="mt-3 space-y-1 text-xs text-charcoal-500">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>
                      {Number(item.latitude).toFixed(5)}, {Number(item.longitude).toFixed(5)}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-charcoal-400" aria-hidden="true" />
                    <span>{t('myReports.submittedOn', { date: formatDate(item.assignedAt) })}</span>
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                  <span className="text-[11px] font-medium text-charcoal-500">
                    {item.acceptanceStatus==='pending'
                      ? t('dispatch.acceptancePending','Pending team acceptance')
                      : item.collectionStartedAt && item.status === 'assigned'
                      ? t('collector.inProgress')
                      : item.status === 'collected'
                        ? t('collector.awaitingAdmin')
                        : item.status === 'resolved'
                          ? t('status.resolved')
                          : t('collector.readyToStart')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTask(item.id)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-forest-900"
                  >
                    <span>{t('collector.viewTask')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
