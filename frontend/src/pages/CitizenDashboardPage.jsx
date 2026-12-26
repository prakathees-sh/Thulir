import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, Building2, ClipboardList, FilePlus2, Leaf, Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import NatureBackground from '../components/backgrounds/NatureBackground.jsx';
import { StatusBadge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import { CardSkeleton } from '../components/ui/Skeleton.jsx';
import { fetchMyReports, fetchMyRewards } from '../services/api.js';
import { getRewardPresentation, summarizeCitizenReports } from '../services/citizenDashboardModel.js';

function formatDate(value, locale) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function PlantIllustration({ stageIndex }) {
  const stemHeight = [0, 15, 31, 46, 54][stageIndex] || 0;
  const leafCount = Math.max(0, stageIndex * 2);
  return <svg className="citizen-plant-illustration" viewBox="0 0 180 150" aria-hidden="true" focusable="false">
    <ellipse cx="90" cy="128" rx="61" ry="9" fill="currentColor" opacity=".12" />
    <path d="M42 126h96" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".45" />
    {stageIndex === 0 ? <path d="M77 118c-2-11 5-18 13-18s15 7 13 18c-8 4-18 4-26 0Z" fill="currentColor" /> : <>
      <path d={`M90 119V${119 - stemHeight}`} stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      {leafCount >= 2 && <><path d={`M89 105c-20 0-27-11-26-23 17 1 27 7 28 23`} fill="currentColor" /><path d={`M92 96c18-1 26-12 24-23-15 2-25 9-26 23`} fill="currentColor" /></>}
      {leafCount >= 4 && <><path d={`M89 89c-16-1-22-11-20-20 14 2 21 7 22 20`} fill="currentColor" /><path d={`M92 80c15-1 21-10 19-19-13 2-20 7-21 19`} fill="currentColor" /></>}
      {stageIndex >= 4 && <path d="M90 70c-12-9-8-19 0-23 8 4 12 14 0 23Z" fill="var(--thulir-lime)" />}
    </>}
    <circle cx="90" cy="30" r="13" fill="currentColor" opacity=".1" />
  </svg>;
}

function DashboardAction({ icon: Icon, title, detail, onClick, accent = false }) {
  return <button type="button" onClick={onClick} className={`citizen-action-card group flex min-h-24 w-full items-center gap-3 border p-4 text-left transition-all ${accent ? 'citizen-action-card--accent' : ''}`}>
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-muted text-action-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-charcoal-900">{title}</span>{detail && <span className="mt-1 block text-xs text-charcoal-500">{detail}</span>}</span>
    <ArrowRight className="h-4 w-4 shrink-0 text-charcoal-400 transition-transform group-hover:translate-x-1" aria-hidden="true" />
  </button>;
}

export default function CitizenDashboardPage({ user, onSelectNav, onViewReport }) {
  const { t, i18n } = useTranslation();
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState(null);
  const [rewardData, setRewardData] = useState(null);
  const [rewardsLoading, setRewardsLoading] = useState(true);
  const [rewardsError, setRewardsError] = useState(null);

  const loadReports = useCallback(async (signal) => {
    setReportsLoading(true);
    setReportsError(null);
    try {
      const response = await fetchMyReports(signal);
      setReports(Array.isArray(response.reports) ? response.reports : []);
    } catch (error) {
      if (error.name !== 'AbortError') setReportsError(error.message || t('citizen.dashboardLoadError'));
    } finally {
      if (!signal?.aborted) setReportsLoading(false);
    }
  }, [t]);

  const loadRewards = useCallback(async (signal) => {
    setRewardsLoading(true);
    setRewardsError(null);
    try {
      setRewardData(await fetchMyRewards(signal));
    } catch (error) {
      if (error.name !== 'AbortError') setRewardsError(error.message || t('citizen.rewardsLoadError'));
    } finally {
      if (!signal?.aborted) setRewardsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    loadReports(controller.signal);
    loadRewards(controller.signal);
    return () => controller.abort();
  }, [user?.id, loadReports, loadRewards]);

  const summary = useMemo(() => summarizeCitizenReports(reports), [reports]);
  const reward = useMemo(() => getRewardPresentation(rewardData), [rewardData]);
  const showRewards = () => document.getElementById('citizen-rewards')?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });

  return <section className="citizen-dashboard mx-auto max-w-7xl px-4 py-6 sm:px-7 sm:py-9 lg:px-8" aria-labelledby="citizen-dashboard-title">
    <header className="citizen-dashboard-hero">
      <NatureBackground variant="citizen" />
      <div className="citizen-dashboard-hero-content">
        <p className="citizen-dashboard-kicker"><Leaf className="h-4 w-4" aria-hidden="true" />{t('citizen.dashboardEyebrow')}</p>
        <h1 id="citizen-dashboard-title">{t('citizen.welcome', { name: user?.fullName || t('roles.citizen') })}</h1>
        <p>{t('citizen.dashboardIntro')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" className="citizen-report-action" onClick={() => onSelectNav('report')}><FilePlus2 className="h-4 w-4" aria-hidden="true" />{t('landing.reportWaste')}</Button>
          <Button variant="glass" size="lg" onClick={() => onSelectNav('my-reports')}>{t('citizen.trackReports')}</Button>
        </div>
      </div>
      <div className="citizen-dashboard-hero-mark" aria-hidden="true"><Sprout className="h-20 w-20" strokeWidth={1.1} /></div>
    </header>

    <div className="citizen-dashboard-bento mt-5">
      <section className="citizen-stats-grid" aria-label={t('citizen.yourReports')}>
        {reportsLoading ? <CardSkeleton count={3} className="grid grid-cols-1 gap-3 sm:grid-cols-3" /> : reportsError ? <ErrorState title={t('citizen.reportsUnavailable')} message={t('citizen.dashboardLoadError')} onRetry={() => loadReports()} retryLabel={t('common.tryAgain')} className="sm:col-span-3" /> : <>
          <Card className="citizen-stat-card" padding="p-4"><p>{t('citizen.reportsSubmitted')}</p><strong>{summary.total}</strong><span>{t('citizen.allTime')}</span></Card>
          <Card className="citizen-stat-card" padding="p-4"><p>{t('citizen.awaitingResolution')}</p><strong>{summary.awaitingResolution}</strong><span>{t('citizen.activeReportHint')}</span></Card>
          <Card className="citizen-stat-card" padding="p-4"><p>{t('status.resolved')}</p><strong>{summary.resolved}</strong><span>{t('citizen.adminConfirmed')}</span></Card>
        </>}
      </section>

      <div className="citizen-dashboard-columns">
        <section className="citizen-recent-card" aria-labelledby="citizen-recent-title">
        <div className="mb-3 flex items-end justify-between gap-3"><div><p className="citizen-card-kicker"><ClipboardList className="h-4 w-4" aria-hidden="true" />{t('citizen.yourReports')}</p><h2 id="citizen-recent-title" className="mt-1 font-display text-xl font-semibold text-charcoal-900">{t('citizen.recentReports')}</h2></div><button type="button" onClick={() => onSelectNav('my-reports')} className="min-h-10 shrink-0 rounded-control px-3 text-sm font-semibold text-action-primary hover:bg-surface-muted">{t('citizen.viewAll')}<span aria-hidden="true"> →</span></button></div>
        {reportsLoading ? <CardSkeleton count={2} className="grid gap-3" /> : reportsError ? <ErrorState title={t('citizen.reportsUnavailable')} message={t('citizen.dashboardLoadError')} onRetry={() => loadReports()} retryLabel={t('common.tryAgain')} /> : summary.recent.length === 0 ? <EmptyState title={t('citizen.noReportsTitle')} description={t('citizen.noReportsHint')} action={<Button variant="primary" onClick={() => onSelectNav('report')}>{t('landing.reportWaste')}</Button>} /> : <div className="citizen-recent-list">{summary.recent.map((report) => <article key={report.id} className="citizen-report-row">
          <span className="citizen-report-index">#{report.id}</span>
          <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold text-charcoal-900">{report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category)}</h3><p className="mt-1 text-xs text-charcoal-500">{formatDate(report.createdAt, i18n.language)} · {report.latitude !== null && report.latitude !== undefined && report.longitude !== null && report.longitude !== undefined && report.latitude !== '' && report.longitude !== '' && Number.isFinite(Number(report.latitude)) && Number.isFinite(Number(report.longitude)) ? `${Number(report.latitude).toFixed(4)}, ${Number(report.longitude).toFixed(4)}` : t('citizen.locationUnavailable')}</p>{report.isDemo && <span className="mt-1 inline-block rounded-full bg-status-warning-bg px-2 py-0.5 text-[10px] font-semibold text-status-warning">{t('common.demo')}</span>}</div>
          <StatusBadge status={report.status} />
          <button type="button" onClick={() => onViewReport(report.id)} className="citizen-report-open" aria-label={`${t('common.viewDetails')} · #${report.id}`}><ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </article>)}</div>}
        </section>
        <div className="citizen-dashboard-side-column">
          <Card as="section" id="citizen-rewards" className="citizen-plant-card" padding="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><p className="citizen-card-kicker"><Award className="h-4 w-4" aria-hidden="true" />{t('citizen.growthAndRewards')}</p><h2 className="mt-1 font-display text-xl font-semibold text-charcoal-900">{t('citizen.yourPlant')}</h2></div>
          {reward && <span className="rounded-full border border-border-subtle bg-surface-muted px-3 py-1 text-xs font-semibold text-charcoal-700">{t(`rewards.stages.${reward.stage}`, t(`rewards.stages.seed`))}</span>}
        </div>
        {rewardsLoading ? <div className="mt-4 grid grid-cols-[8rem_1fr] items-center gap-4"><div className="h-28 rounded-card bg-surface-muted animate-pulse" /><div className="space-y-3"><div className="h-4 w-3/4 rounded bg-surface-muted animate-pulse" /><div className="h-3 w-full rounded bg-surface-muted animate-pulse" /></div></div> : rewardsError || !reward ? <ErrorState title={t('citizen.rewardsUnavailable')} message={rewardsError || t('citizen.rewardsUnavailableHint')} onRetry={() => loadRewards()} retryLabel={t('common.tryAgain')} className="mt-4" /> : <>
          <div className="citizen-plant-summary mt-3">
            <div className="citizen-plant-visual"><PlantIllustration stageIndex={reward.stageIndex} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-charcoal-500">{t('citizen.confirmedPoints')}</p>
              <p className="citizen-points-value">{Number(reward.confirmedPoints).toLocaleString(i18n.language)}</p>
              <p className="mt-1 text-xs text-charcoal-500">{t('citizen.confirmedEvents', { count: reward.confirmedEvents })} · {t('citizen.activeRewardDays', { count: reward.activeDays })}</p>
              {reward.pendingRewards > 0 && <p className="mt-2 text-xs font-semibold text-status-warning">{t('citizen.pendingRewards', { count: reward.pendingRewards })}</p>}
            </div>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-charcoal-800">{reward.nextThreshold === null ? t('citizen.finalGrowthStage') : t('citizen.progressToNext', { count: reward.eventsToNext })}</span><span className="tabular-nums text-charcoal-500">{reward.progress === null ? '—' : `${Math.round(reward.progress * 100)}%`}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-label={t('citizen.plantProgress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={reward.progress === null ? 0 : Math.round(reward.progress * 100)}><div className="citizen-plant-progress h-full rounded-full" style={{ width: reward.progress === null ? '0%' : `${Math.round(reward.progress * 100)}%` }} /></div>
          </div>
          <ul className="citizen-achievement-list mt-4" aria-label={t('citizen.achievements')}>
            {reward.achievements.map((achievement) => <li key={achievement.key} className={achievement.unlocked ? 'is-unlocked' : ''}><span className="citizen-achievement-dot" aria-hidden="true" /><span className="min-w-0 flex-1"><b>{t(`rewards.achievements.${achievement.key}`, achievement.key)}</b><small>{achievement.progress}/{achievement.threshold}</small></span><span className="text-[11px] font-semibold">{achievement.unlocked ? t('citizen.earned') : t('citizen.inProgress')}</span></li>)}
          </ul>
        </>}
          </Card>
          <aside className="citizen-quick-actions" aria-label={t('citizen.quickActions')}>
        <div className="mb-3"><p className="citizen-card-kicker"><Building2 className="h-4 w-4" aria-hidden="true" />{t('citizen.communityTools')}</p><h2 className="mt-1 font-display text-xl font-semibold text-charcoal-900">{t('citizen.quickActions')}</h2></div>
        <div className="grid gap-2">
          <DashboardAction icon={FilePlus2} title={t('landing.reportWaste')} detail={t('citizen.startReportHint')} accent onClick={() => onSelectNav('report')} />
          <DashboardAction icon={ClipboardList} title={t('citizen.trackReports')} detail={t('citizen.reviewStatusHint')} onClick={() => onSelectNav('my-reports')} />
          <DashboardAction icon={Building2} title={t('facilities.title')} detail={t('citizen.facilityDiscoveryHint')} onClick={() => onSelectNav('facilities')} />
          <DashboardAction icon={Award} title={t('citizen.growthAndRewards')} detail={t('citizen.rewardProgressHint')} onClick={showRewards} />
          <DashboardAction icon={Sprout} title={t('citizen.cleanGrow')} detail={t('citizen.companionDiscovery')} accent onClick={() => onSelectNav('companion')} />
        </div>
          </aside>
        </div>
      </div>
    </div>
  </section>;
}
