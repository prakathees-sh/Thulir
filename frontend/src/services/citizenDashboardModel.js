const TERMINAL_REPORT_STATUSES = new Set(['resolved', 'rejected']);

export function summarizeCitizenReports(reports = []) {
  const safeReports = Array.isArray(reports) ? reports : [];
  return {
    total: safeReports.length,
    awaitingResolution: safeReports.filter((report) => !TERMINAL_REPORT_STATUSES.has(report.status)).length,
    resolved: safeReports.filter((report) => report.status === 'resolved').length,
    recent: safeReports.slice(0, 3),
  };
}

export function getRewardPresentation(rewards) {
  if (!rewards || rewards.mode !== 'server_confirmed' || !rewards.plant || !rewards.summary) return null;
  const stageIndex = Number(rewards.plant.index);
  if (!Number.isInteger(stageIndex) || stageIndex < 0 || stageIndex > 4) return null;
  return {
    stage: rewards.plant.stage,
    stageIndex,
    progress: Number.isFinite(Number(rewards.plant.progress)) ? Math.max(0, Math.min(1, Number(rewards.plant.progress))) : null,
    currentThreshold: rewards.plant.currentThreshold,
    nextThreshold: rewards.plant.nextThreshold,
    eventsToNext: rewards.plant.eventsToNext,
    confirmedPoints: rewards.summary.confirmedPoints,
    confirmedEvents: rewards.summary.confirmedEvents,
    activeDays: rewards.summary.activeDays,
    pendingRewards: rewards.summary.pendingRewards,
    achievements: Array.isArray(rewards.achievements) ? rewards.achievements : [],
    events: Array.isArray(rewards.events) ? rewards.events : [],
    displayName: rewards.displayName || '',
    leaderboardOptOut: Boolean(rewards.leaderboardOptOut),
  };
}
