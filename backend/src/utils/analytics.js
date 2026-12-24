import {
  PRIORITY_CONFIG,
  UNRESOLVED_STATUSES,
  calculatePriority,
  countNearbyUnresolved,
  getEffectivePriority,
  getPriorityLevelForScore,
  haversineKm,
} from './priorityEngine.js';

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

const getUtcDateKey = (isoString) => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
};

const getIsoWeekKey = (isoString) => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() - day + 1); // Monday start
  return utc.toISOString().slice(0, 10);
};

export const enrichReportWithLivePriority = (row, allRows, now = new Date(), facilities = []) => {
  const nearbyCount = countNearbyUnresolved(row, allRows, PRIORITY_CONFIG.nearbyRadiusKm);
  const repeatedReportCount = allRows.filter((other) => other.id !== row.id && other.category === row.category && other.status !== 'rejected' && other.created_at && Math.abs(new Date(other.created_at)-new Date(row.created_at)) <= 30*86400000 && Number.isFinite(Number(other.latitude)) && Number.isFinite(Number(other.longitude)) && haversineKm(Number(row.latitude),Number(row.longitude),Number(other.latitude),Number(other.longitude)) <= PRIORITY_CONFIG.repeatedLocationRadiusKm).length;
  const nearPublicLocation = facilities.some((facility) => {
    if(facility.status!=='operational'||facility.is_active!==1||facility.approval_status!=='approved'||facility.public_dropoff!==1||facility.verification_status!=='verified') return false;
    let accepted=[];try{accepted=JSON.parse(facility.accepted_materials||'[]')}catch{}
    return accepted.includes(row.category)&&Number.isFinite(Number(facility.latitude))&&haversineKm(Number(row.latitude),Number(row.longitude),Number(facility.latitude),Number(facility.longitude))<=PRIORITY_CONFIG.publicLocationRadiusKm;
  });
  const recalculated = calculatePriority({
    category: row.category,
    issueCategoryPriority: row.issue_category ? ({overflowing_dustbin:'medium',illegal_dumping:'high',recyclable_accumulation:'medium',organic_accumulation:'medium',public_littering:'low',hazardous_waste:'critical'}[row.issue_category]||null) : null,
    estimatedWeightKg: row.estimated_weight_kg,
    createdAt: row.created_at,
    severityLevel: row.severity_level || 'unassessed',
    reportedSeverityLevel: row.reported_severity || 'unassessed',
    nearSensitiveLocation: Boolean(row.near_sensitive_location),
    nearbyUnresolvedCount: nearbyCount,
    repeatedReportCount,
    nearPublicLocation,
    now,
  });

  const existing = getEffectivePriority({
    ...row,
    priority_score: recalculated.score,
    priority_level: recalculated.level,
    priority_factors: recalculated.factors,
  });

  return {
    ...existing,
    nearbyUnresolvedCount: nearbyCount,
  };
};

export const computeSummaryMetrics = (reports = []) => {
  const totalReports = reports.length;
  const pendingReports = reports.filter(
    (r) => r.status === 'submitted' || r.status === 'under_review'
  ).length;
  const assignedReports = reports.filter((r) => r.status === 'assigned').length;
  const collectedReports = reports.filter((r) => r.status === 'collected').length;
  const resolvedReports = reports.filter((r) => r.status === 'resolved').length;
  const rejectedReports = reports.filter((r) => r.status === 'rejected').length;

  const eligibleForResolution = totalReports - rejectedReports;
  const resolutionRate =
    eligibleForResolution > 0
      ? Number(((resolvedReports / eligibleForResolution) * 100).toFixed(1))
      : 0;

  const resolutionHours = [];
  for (const r of reports) {
    if (r.status !== 'resolved' || !r.resolved_at || !r.created_at) continue;
    const startMs = new Date(r.created_at).getTime();
    const endMs = new Date(r.resolved_at).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      resolutionHours.push((endMs - startMs) / (1000 * 60 * 60));
    }
  }

  const avgResolutionTimeHours =
    resolutionHours.length > 0
      ? Number(
          (resolutionHours.reduce((sum, h) => sum + h, 0) / resolutionHours.length).toFixed(1)
        )
      : null;

  return {
    totalReports,
    pendingReports,
    assignedReports,
    collectedReports,
    resolvedReports,
    rejectedReports,
    resolutionRate,
    avgResolutionTimeHours,
  };
};

export const computeCategoryDistribution = (reports = []) => {
  if (reports.length === 0) return [];
  const counts = new Map();
  for (const r of reports) {
    const key = r.category || 'Other';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: Number(((count / reports.length) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
};

export const computePriorityDistribution = (enrichedReports = []) => {
  const counts = { low: 0, medium: 0, high: 0, critical: 0 };
  for (const item of enrichedReports) {
    const level = item.priority?.level || 'low';
    if (level in counts) counts[level] += 1;
  }
  return ['low', 'medium', 'high', 'critical'].map((level) => ({
    level,
    label: PRIORITY_LABELS[level],
    count: counts[level],
  }));
};

export const computeReportingTrends = (reports = [], granularity = 'daily') => {
  if (reports.length === 0) return [];
  const mode = granularity === 'weekly' ? 'weekly' : 'daily';
  const buckets = new Map();

  for (const r of reports) {
    const key = mode === 'weekly' ? getIsoWeekKey(r.created_at) : getUtcDateKey(r.created_at);
    if (!key) continue;
    if (!buckets.has(key)) {
      buckets.set(key, { period: key, label: mode === 'weekly' ? `Wk ${key}` : key, count: 0, resolvedCount: 0 });
    }
    const bucket = buckets.get(key);
    bucket.count += 1;
    if (r.status === 'resolved') {
      bucket.resolvedCount += 1;
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.period.localeCompare(b.period));
};

export const computeHotspotClusters = (
  rawReports = [],
  enrichedById = new Map(),
  { radiusKm = PRIORITY_CONFIG.nearbyRadiusKm, minReports = 2 } = {}
) => {
  const unresolved = rawReports.filter(
    (r) =>
      UNRESOLVED_STATUSES.has(r.status) &&
      Number.isFinite(Number(r.latitude)) &&
      Number.isFinite(Number(r.longitude))
  );

  if (unresolved.length < minReports) {
    return [];
  }

  const visited = new Set();
  const clusters = [];

  for (const seed of unresolved) {
    if (visited.has(seed.id)) continue;

    const seedLat = Number(seed.latitude);
    const seedLng = Number(seed.longitude);
    const members = [];

    for (const candidate of unresolved) {
      if (visited.has(candidate.id)) continue;
      const dist = haversineKm(seedLat, seedLng, Number(candidate.latitude), Number(candidate.longitude));
      if (dist <= radiusKm) {
        members.push(candidate);
      }
    }

    if (members.length < minReports) continue;

    for (const m of members) visited.add(m.id);

    const avgLat = members.reduce((s, m) => s + Number(m.latitude), 0) / members.length;
    const avgLng = members.reduce((s, m) => s + Number(m.longitude), 0) / members.length;

    const scores = members.map((m) => enrichedById.get(m.id)?.priority?.score ?? m.priority_score ?? 0);
    const maxScore = Math.max(...scores);
    const avgScore = Math.round(scores.reduce((s, v) => s + v, 0) / scores.length);
    const clusterScore = Math.max(maxScore, avgScore);

    const categorySet = [...new Set(members.map((m) => m.category))];
    const categoryCounts=new Map();for(const member of members)categoryCounts.set(member.category,(categoryCounts.get(member.category)||0)+1);
    const dominantCategory=[...categoryCounts.entries()].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))[0]?.[0]||null;
    const oldestUnresolvedAt=members.map((m)=>m.created_at).filter(Boolean).sort()[0]||null;

    clusters.push({
      id: `hotspot-${clusters.length + 1}`,
      latitude: Number(avgLat.toFixed(6)),
      longitude: Number(avgLng.toFixed(6)),
      reportCount: members.length,
      unresolvedCount: members.length,
      averagePriority: avgScore,
      highestPriority: maxScore,
      oldestUnresolvedAt,
      dominantCategory,
      priorityScore: clusterScore,
      priorityLevel: getPriorityLevelForScore(clusterScore),
      categories: categorySet,
      reportIds: members.map((m) => m.id),
    });
  }

  return clusters.sort((a, b) => b.reportCount - a.reportCount || b.priorityScore - a.priorityScore);
};

export const computeCollectorPerformance = (collectors = [], reports = [], assignments = []) => {
  return collectors.map((collector) => {
    const collectorReports = reports.filter((r) => r.assigned_collector_id === collector.id);
    const collectorAssignments = assignments.filter((a) => a.collector_id === collector.id);

    const assignedTasks = collectorReports.filter((r) => r.status === 'assigned').length;
    const pendingTasks = collectorReports.filter(
      (r) => r.status === 'assigned'
    ).length;

    const completedAssignments = collectorAssignments.filter((a) => Boolean(a.collected_at));
    const completedReportCount = collectorReports.filter(
      (r) => r.status === 'collected' || r.status === 'resolved'
    ).length;
    const completedCollections = Math.max(completedAssignments.length, completedReportCount);

    const durationsMin = [];
    for (const a of collectorAssignments) {
      if (!a.collection_started_at || !a.collected_at) continue;
      const startMs = new Date(a.collection_started_at).getTime();
      const endMs = new Date(a.collected_at).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        durationsMin.push((endMs - startMs) / (1000 * 60));
      }
    }

    const avgCollectionDurationMinutes =
      durationsMin.length > 0
        ? Number((durationsMin.reduce((s, d) => s + d, 0) / durationsMin.length).toFixed(1))
        : null;

    return {
      collectorId: collector.id,
      fullName: collector.full_name,
      email: collector.email,
      assignedTasks,
      completedCollections,
      pendingTasks,
      avgCollectionDurationMinutes,
    };
  });
};
