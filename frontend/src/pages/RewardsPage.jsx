import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Check, Clock3, Crown, Leaf, LockKeyhole, ShieldCheck, Sprout, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import EmptyState from '../components/ui/EmptyState.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import { CardSkeleton } from '../components/ui/Skeleton.jsx';
import { fetchMyRewards, fetchRewardLeaderboard, updateRewardSettings } from '../services/api.js';
import { getRewardPresentation } from '../services/citizenDashboardModel.js';
import { getNewlyConfirmedReward } from '../services/rewardCelebration.js';

const STAGES = ['seed', 'sprout', 'young_plant', 'mature_plant', 'bloom'];
const statusKey = { pending: 'statusPending', confirmed: 'statusConfirmed', rejected: 'statusRejected', corrected: 'statusCorrected' };

function PlantArt({ index, stageLabel }) {
  const heights = [0, 22, 50, 78, 94];
  const height = heights[index] ?? 0;
  return <svg className="reward-plant-art" viewBox="0 0 300 260" role="img" aria-label={stageLabel}>
    <ellipse cx="150" cy="222" rx="103" ry="15" fill="currentColor" opacity=".1" />
    <path d="M55 220c20-10 47-13 95-13s75 3 95 13" fill="none" stroke="#8b6849" strokeWidth="3" strokeLinecap="round" />
    <path d="M78 220c14 8 27 11 41 10m103-10c-14 8-27 11-41 10" fill="none" stroke="#8b6849" strokeWidth="1.5" opacity=".7" />
    {index === 0 ? <g className="reward-growth"><path d="M132 207c-7-19 1-31 18-33 16 10 15 25 4 36-8 2-15 1-22-3Z" fill="#9b7049"/><path d="M148 179v34" stroke="#725238" strokeWidth="2"/><path d="M136 216c8-4 17-4 25 0" stroke="#247A57" strokeWidth="2" strokeLinecap="round"/></g> : <g className="reward-growth">
      <path d={`M150 212V${212 - height}`} stroke="#247A57" strokeWidth={index > 2 ? 6 : 4} strokeLinecap="round" />
      <path d="M150 210c-9 13-15 17-27 22m27-20c11 12 18 16 30 20" fill="none" stroke="#247A57" strokeWidth="2" strokeLinecap="round" />
      {index >= 1 && <><path className="reward-leaf" d="M149 194c-28 1-39-14-34-33 24-1 38 10 34 33Z" fill="#247A57"/><path className="reward-leaf" d="M151 180c27-2 37-17 30-35-23 3-36 16-30 35Z" fill="#438963"/></>}
      {index >= 2 && <><path className="reward-leaf" d="M149 167c-22-2-31-14-26-29 18 1 28 10 26 29Z" fill="#438963"/><path className="reward-leaf" d="M151 151c21-2 29-14 23-28-18 2-27 12-23 28Z" fill="#247A57"/></>}
      {index >= 3 && <><path className="reward-leaf" d="M148 133c-18-10-16-25-2-34 15 8 18 20 2 34Z" fill="#5f9a6d"/><path className="reward-leaf" d="M151 119c-7-17 1-28 16-31 9 15 4 26-16 31Z" fill="#247A57"/></>}
      {index >= 4 && <><path className="reward-leaf" d="M150 106c-17-14-11-29 2-34 14 11 13 23-2 34Z" fill="#C4F35A"/><circle cx="151" cy="92" r="4" fill="#b78842"/></>}
    </g>}
    <path d="M70 229c28 5 53 6 80 6s54-1 80-6" fill="none" stroke="#8b6849" strokeWidth="1" opacity=".48" />
  </svg>;
}

function AchievementCard({ achievement, t }) {
  const unlocked = Boolean(achievement.unlocked);
  const milestone = achievement.key === 'bloom_keeper';
  return <article className={`reward-achievement ${unlocked ? 'is-unlocked' : 'is-locked'} ${milestone ? 'is-milestone' : ''}`}>
    <span className="reward-achievement-mark" aria-hidden="true">{unlocked ? <Check size={17} /> : milestone ? <LockKeyhole size={16} /> : <Award size={16} />}</span>
    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3>{t(`rewards.achievements.${achievement.key}`, achievement.key)}</h3>{milestone && <span className="reward-milestone-label">{t('rewardExperience.milestone')}</span>}</div>
      <p>{t('rewardExperience.requirements')}: {achievement.progress}/{achievement.threshold}</p>
      <div className="reward-badge-meter" role="progressbar" aria-label={`${t(`rewards.achievements.${achievement.key}`, achievement.key)} · ${t('rewardExperience.requirements')}`} aria-valuemin={0} aria-valuemax={Number(achievement.threshold) || 0} aria-valuenow={Number(achievement.progress) || 0}><span style={{ width: `${achievement.threshold > 0 ? Math.min(100, Math.max(0, achievement.progress / achievement.threshold * 100)) : unlocked ? 100 : 0}%` }} /></div>
    </div><span className="reward-badge-state">{unlocked ? t('rewardExperience.earned') : t('rewardExperience.locked')}</span>
  </article>;
}

export default function RewardsPage({ user, onSelectNav }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('weekly');
  const [board, setBoard] = useState([]);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState('');
  const [saving, setSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [celebration, setCelebration] = useState(null);

  const loadRewards = useCallback(async (signal) => {
    setLoading(true); setError('');
    try {
      const result = await fetchMyRewards(signal);
      setData(result);
      try { setCelebration(getNewlyConfirmedReward(result, window.localStorage)); } catch { setCelebration(null); }
    }
    catch (err) { if (err.name !== 'AbortError') setError(err.message || t('rewardExperience.loadError')); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [t]);

  useEffect(() => { const controller = new AbortController(); loadRewards(controller.signal); return () => controller.abort(); }, [loadRewards, user?.id]);

  const loadBoard = useCallback(async (signal) => {
    setBoardLoading(true); setBoardError('');
    try { const result = await fetchRewardLeaderboard(period, signal); setBoard(Array.isArray(result.entries) ? result.entries : []); }
    catch (err) { if (err.name !== 'AbortError') setBoardError(err.message || t('rewardExperience.leaderboardError')); }
    finally { if (!signal?.aborted) setBoardLoading(false); }
  }, [period, t]);

  useEffect(() => { const controller = new AbortController(); loadBoard(controller.signal); return () => controller.abort(); }, [loadBoard]);

  const reward = useMemo(() => getRewardPresentation(data), [data]);
  const updateOptOut = async (event) => {
    if (!data || saving) return;
    const next = event.target.checked;
    setSaving(true); setSettingsMessage('');
    try {
      const result = await updateRewardSettings({ displayName: data.displayName, leaderboardOptOut: next });
      setData((current) => ({ ...current, displayName: result.displayName, leaderboardOptOut: result.leaderboardOptOut }));
      setSettingsMessage(t('rewardExperience.settingsSaved'));
      if (next) setBoard([]); else loadBoard();
    } catch (err) { setSettingsMessage(err.message || t('rewardExperience.settingsError')); }
    finally { setSaving(false); }
  };

  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
  };

  if (loading) return <main className="reward-experience mx-auto max-w-7xl px-4 py-8 sm:px-7 lg:px-8" aria-busy="true"><CardSkeleton count={3} className="grid gap-5 lg:grid-cols-3" /></main>;
  if (error || !reward) return <main className="mx-auto max-w-5xl px-4 py-10">{error ? <ErrorState title={t('rewardExperience.loadError')} message={error} onRetry={() => loadRewards()} retryLabel={t('common.tryAgain')} /> : <ErrorState title={t('rewardExperience.loadError')} message={t('citizen.rewardsUnavailableHint')} onRetry={() => loadRewards()} retryLabel={t('common.tryAgain')} />}</main>;

  const stageLabel = t(`rewards.stages.${reward.stage}`, t('rewards.stages.seed'));
  const eventStatus = (status) => t(`rewardExperience.${statusKey[status] || 'statusPending'}`);
  const currentName = data.displayName || user?.fullName;
  const currentRank = board.find((entry) => entry.displayName === currentName)?.rank;

  return <main className="reward-experience mx-auto max-w-7xl px-4 py-6 sm:px-7 sm:py-9 lg:px-8" aria-labelledby="reward-page-title">
    <header className="reward-page-header"><div><p className="citizen-card-kicker"><Sprout size={17} aria-hidden="true" />{t('citizen.growthAndRewards')}</p><h1 id="reward-page-title">{t('rewardExperience.title')}</h1><p>{t('rewardExperience.subtitle')}</p></div><div className="reward-header-actions"><span className="reward-server-mark"><ShieldCheck size={17} aria-hidden="true" />{t('rewardExperience.serverConfirmed')}</span><button type="button" className="reward-launch-button" onClick={() => onSelectNav?.('companion')}><Leaf size={17} aria-hidden="true" />{t('citizen.cleanGrow')}</button></div></header>

    {celebration && <div className="reward-confirmation-banner" role="status" aria-live="polite"><span aria-hidden="true">✦</span><p>{t('rewardExperience.rewardConfirmed', { count: Number(celebration.points || 0) })}</p><button type="button" onClick={() => setCelebration(null)} aria-label={t('common.close')}>×</button></div>}
    <section className="reward-hero-panel" aria-label={t('citizen.yourPlant')}>
      <div className="reward-hero-art"><PlantArt key={reward.stageIndex} index={reward.stageIndex} stageLabel={`${t('citizen.yourPlant')}: ${stageLabel}`} /><span className="reward-soil-label">{t('citizen.yourPlant')}</span></div>
      <div className="reward-hero-copy"><span className="reward-stage-pill">{stageLabel}</span><h2 aria-live="polite">{stageLabel}</h2><p className="reward-stage-summary">{reward.confirmedEvents} · {t('rewardExperience.confirmedEvents').toLocaleLowerCase(i18n.language)}</p>
        <div className="reward-metrics"><article><span>{t('rewardExperience.confirmedPoints')}</span><strong>{Number(reward.confirmedPoints || 0).toLocaleString(i18n.language)}</strong></article><article><span>{t('rewardExperience.pendingClaims')}</span><strong>{Number(reward.pendingRewards || 0).toLocaleString(i18n.language)}</strong></article></div>
        <div className="reward-progress-heading"><strong>{reward.nextThreshold === null ? t('rewardExperience.finalStage') : t('rewardExperience.growthProgress')}</strong><span>{reward.nextThreshold === null ? stageLabel : t('rewardExperience.nextMilestone') + ` · ${reward.eventsToNext}`}</span></div>
        <div className="reward-main-meter" role="progressbar" aria-label={t('rewardExperience.growthProgress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((reward.progress || 0) * 100)}><span style={{ width: `${Math.round((reward.progress || 0) * 100)}%` }} /></div>
        <ol className="reward-stage-steps" aria-label={t('rewardExperience.completedStages')}>{STAGES.map((stage, index) => <li key={stage} className={index <= reward.stageIndex ? 'is-complete' : ''} aria-current={index === reward.stageIndex ? 'step' : undefined}><span aria-hidden="true">{index < reward.stageIndex ? '✓' : index + 1}</span><small>{t(`rewards.stages.${stage}`)}</small></li>)}</ol>
      </div>
    </section>

    <div className="reward-content-grid">
      <section className="reward-panel reward-achievements-panel"><div className="reward-panel-heading"><div><p>{t('rewardExperience.milestone')}</p><h2>{t('citizen.achievements')}</h2></div><Award size={20} aria-hidden="true" /></div>
        {reward.achievements.length ? <div className="reward-achievement-list">{reward.achievements.map((achievement) => <AchievementCard key={achievement.key} achievement={achievement} t={t} />)}</div> : <EmptyState title={t('citizen.achievements')} description={t('rewardExperience.noActivity')} />}
      </section>

      <section className="reward-panel reward-activity-panel"><div className="reward-panel-heading"><div><p>{t('rewardExperience.activity')}</p><h2>{t('rewardExperience.pendingClaims')}: {reward.pendingRewards}</h2></div><Clock3 size={20} aria-hidden="true" /></div>
        <p className="reward-verification-note"><ShieldCheck size={16} aria-hidden="true" />{t('rewardExperience.verificationNote')}</p>
        {reward.events.length ? <ol className="reward-event-list">{reward.events.map((item) => <li key={item.id}><span className={`reward-event-icon status-${item.status}`} aria-hidden="true">{item.status === 'confirmed' ? <Check size={15} /> : <Clock3 size={15} />}</span><div className="min-w-0 flex-1"><strong>{t(`categories.${item.category}`, item.category || '—')}</strong><p>{formatDate(item.confirmed_at || item.created_at)} · {t('rewardExperience.source')}: {String(item.source || '').replaceAll('_', ' ')}</p>{item.review_note && <small>{t('rewardExperience.reviewNote')}: {item.review_note}</small>}</div><div className="reward-event-trailing"><span className={`reward-status status-${item.status}`}>{eventStatus(item.status)}</span><b>{item.status === 'confirmed' ? t('rewardExperience.pointsValue', { count: Number(item.points || 0) }) : '—'}</b></div></li>)}</ol> : <EmptyState title={t('rewardExperience.noActivity')} description={t('rewardExperience.verificationNote')} />}
      </section>

      <section className="reward-panel reward-leaderboard-panel"><div className="reward-leaderboard-heading"><div><p>{t('rewardExperience.leaderboard')}</p><h2><Trophy size={20} aria-hidden="true" />{t('rewardExperience.leaderboard')}</h2></div><div className="reward-period-tabs" role="tablist" aria-label={t('rewardExperience.leaderboard')}><button type="button" role="tab" aria-selected={period === 'weekly'} onClick={() => setPeriod('weekly')}>{t('rewardExperience.weekly')}</button><button type="button" role="tab" aria-selected={period === 'all_time'} onClick={() => setPeriod('all_time')}>{t('rewardExperience.allTime')}</button></div></div>
        <div className="reward-privacy"><label><input type="checkbox" checked={Boolean(data.leaderboardOptOut)} disabled={saving} onChange={updateOptOut} />{t('rewardExperience.optOut')}</label><p>{data.leaderboardOptOut ? t('rewardExperience.optedOut') : t('rewardExperience.privacyHint')}</p>{settingsMessage && <p role="status">{settingsMessage}</p>}</div>
        {boardLoading ? <div className="py-5"><CardSkeleton count={4} className="space-y-2" /></div> : boardError ? <ErrorState title={t('rewardExperience.leaderboardError')} message={boardError} onRetry={() => loadBoard()} retryLabel={t('common.tryAgain')} /> : data.leaderboardOptOut ? <p className="reward-board-empty">{t('rewardExperience.optedOut')}</p> : board.length === 0 ? <p className="reward-board-empty">{t('rewardExperience.leaderboardEmpty')}</p> : <ol className="reward-leaderboard">{board.map((entry, index) => <li key={`${entry.displayName}-${index}`} className={`${index < 3 ? `rank-${index + 1}` : ''} ${entry.displayName === currentName ? 'is-current-citizen' : ''}`}><span className="reward-rank">{index === 0 ? <Crown size={17} aria-label="1" /> : entry.rank}</span><span className="reward-board-name">{entry.displayName}{entry.displayName === currentName && <small>{t('rewardExperience.you')}</small>}</span><strong>{Number(entry.points).toLocaleString(i18n.language)}</strong><span className="reward-board-points">{t('rewardExperience.entryCount', { count: entry.confirmedEvents })}</span></li>)}</ol>}
        {currentRank && !data.leaderboardOptOut && <p className="reward-current-rank">{t('rewardExperience.rank')}: {currentRank}</p>}
      </section>
    </div>
  </main>;
}
