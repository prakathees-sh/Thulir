import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Calendar, CheckCircle2, Clock, MapPin, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { CardSkeleton } from '../../components/ui/Skeleton.jsx';
import { fetchCollectorDashboard, resolveAssetUrl } from '../../services/api.js';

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

export default function CollectorDashboardPage({ user, onOpenTask, onSelectNav }) {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async (signal) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchCollectorDashboard(signal);
      setData(result);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || t('common.loading'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton count={3} />
        <CardSkeleton count={2} className="grid grid-cols-1 gap-5 md:grid-cols-2" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => loadDashboard()}
          className="mt-3 font-medium underline underline-offset-4"
        >
          {t('common.tryAgain')}
        </button>
      </div>
    );
  }

  const summary = data?.summary || {
    assignedTasks: 0,
    activeCollections: 0,
    completedCollections: 0,
    awaitingAdminVerification: 0,
  };
  const recentAssignments = data?.recentAssignments || [];
  const worker=data?.worker||{};
  const nextShift=data?.schedule?.upcoming?.[0];

  const cards = [
    {
      label: t('collector.assignedTasks'),
      value: summary.assignedTasks,
      icon: Truck,
      hint: t('collector.assignedHint'),
    },
    {
      label: t('collector.activeCollections'),
      value: summary.activeCollections,
      icon: Clock,
      hint: t('collector.activeHint'),
    },
    {
      label: t('collector.completedCollections'),
      value: summary.completedCollections,
      icon: CheckCircle2,
      hint: t('collector.awaitingVerification', { count: summary.awaitingAdminVerification || 0 }),
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
            {t('collector.welcome', { name: user.fullName })}
          </h2>
          <p className="mt-1 text-sm text-charcoal-500">
            {t('collector.dashboardSubtitle')}
          </p>
        </div>

        <Button
          variant="emerald"
          onClick={() => onSelectNav('collector-assignments')}
        >
          <span>{t('collector.viewAllTasks')}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} hover>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-charcoal-500">{card.label}</p>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mint-100/70 text-emerald-700">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-bold tracking-tight text-charcoal-900">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-charcoal-400">{card.hint}</p>
            </Card>
          );
        })}
      </div>

      <Card><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-xs text-charcoal-500">{t('workforce.currentAvailability','Current availability')}</p><p className="mt-1 font-semibold capitalize text-charcoal-900">{t(`workforce.status.${worker.availability}`,worker.availability||'—')}</p></div><div><p className="text-xs text-charcoal-500">{t('workforce.currentShift','Current / next shift')}</p><p className="mt-1 font-semibold text-charcoal-900">{nextShift?`${formatDate(nextShift.startsAt)} · ${new Date(nextShift.startsAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`:t('workforce.noUpcoming','No upcoming shifts')}</p></div><div><p className="text-xs text-charcoal-500">{t('workforce.capacity','Task capacity')}</p><p className="mt-1 font-semibold text-charcoal-900">{worker.activeAssignments||0}/{worker.maxActiveTasks||0} · {t(`workforce.band.${worker.workloadBand}`,worker.workloadBand||'available')}</p></div><div><p className="text-xs text-charcoal-500">{t('workforce.dailyWorkload','Completed today')}</p><p className="mt-1 font-semibold text-charcoal-900">{worker.completedToday||0} · {t('workforce.recollections','Recollections')}: {worker.recollectionTasks||0}</p></div></div>{data?.schedule?.upcoming?.length>1&&<p className="mt-4 border-t border-border-subtle pt-3 text-xs text-charcoal-500">{t('workforce.upcomingShifts','Upcoming shifts')}: {data.schedule.upcoming.slice(1,4).map(s=>`${formatDate(s.startsAt)} ${new Date(s.startsAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`).join(' · ')}</p>}</Card>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-charcoal-900">
            {t('collector.recentAssignments')}
          </h3>
          <button
            type="button"
            onClick={() => onSelectNav('collector-assignments')}
            className="text-xs font-semibold text-emerald-700 hover:text-forest-900"
          >
            {t('collector.openTaskList')}
          </button>
        </div>

        {recentAssignments.length === 0 ? (
          <Card className="text-center" padding="px-6 py-12">
            <p className="font-display text-sm font-bold text-charcoal-900">
              {t('collector.noTasksTitle')}
            </p>
            <p className="mt-1 text-xs text-charcoal-500">
              {t('collector.noTasksSubtitle')}
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {recentAssignments.map((task) => (
              <Card
                key={task.id}
                as="article"
                hover
                padding="p-0"
                className="flex flex-col overflow-hidden"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-surface-muted">
                  <img
                    src={resolveAssetUrl(task.imagePath)}
                    alt={`${task.category} report #${task.id}`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-charcoal-700">
                      {t('myReports.reportNumber', { id: task.id })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <PriorityBadge level={task.priorityLevel} />
                      <StatusBadge status={task.status} />
                    </div>
                  </div>
                  <h4 className="mt-2.5 font-display text-base font-bold text-charcoal-900">
                    {t(`categories.${task.category}`, task.category)}
                  </h4>
                  <div className="mt-2 space-y-1 text-xs text-charcoal-500">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>
                        {Number(task.latitude).toFixed(5)}, {Number(task.longitude).toFixed(5)}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-charcoal-400" aria-hidden="true" />
                      <span>{t('myReports.submittedOn', { date: formatDate(task.assignedAt) })}</span>
                    </p>
                  </div>
                  <div className="mt-4 border-t border-border-subtle pt-3">
                    <button
                      type="button"
                      onClick={() => onOpenTask(task.id)}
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
      </section>
    </div>
  );
}
