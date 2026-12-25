import { findTNPCBZone, TNPCB_ZONES } from './tnRegions.js';
import { computeCategoryDistribution, computeHotspotClusters, computePriorityDistribution, computeReportingTrends, computeSummaryMetrics } from './analytics.js';
import { operationsDateKey } from './timePolicy.js';

const isDemo = (row) => Number(row?.is_demo ?? row?.report_is_demo ?? row?.facility_is_demo ?? 0) === 1;
const zoneOf = (report) => findTNPCBZone(report?.district) || report?.region_zone || 'Unknown zone';
const inDateRange = (value, fromDate, toDate) => {
  if (!value) return false;
  const key = operationsDateKey(value);
  return Boolean(key && (!fromDate || key >= fromDate) && (!toDate || key <= toDate));
};
const filteredByScope = (row, filters) => {
  if (!filters.includeDemo && isDemo(row)) return false;
  if (filters.category && row.category !== filters.category) return false;
  if (filters.zone && zoneOf(row).toLocaleLowerCase('en') !== filters.zone.toLocaleLowerCase('en')) return false;
  return true;
};
const sumNullable = (values) => values.length ? Number(values.reduce((sum, value) => sum + Number(value), 0).toFixed(3)) : null;

export const aggregateOperationalAnalytics = ({
  reports = [], assignments = [], receipts = [], processingEvents = [], statusHistory = [],
  workforce = { employees: [], teams: [] }, relationships = [], filters = {}, trend = 'daily', now = new Date(),
}) => {
  const fromDate = filters.fromDate || '', toDate = filters.toDate || '';
  const markedPairs = relationships.filter((item) => item.status === 'marked' && item.relationship_type === 'duplicate');
  const duplicateIds = new Set();
  for (const pair of markedPairs) {
    if (Number(pair.report_id)) duplicateIds.add(Number(pair.report_id));
  }
  const byReportId = new Map(reports.map((report) => [Number(report.id), report]));
  const inReportScope = (report) => report && filteredByScope(report, filters);
  const scopedReportRows = reports.filter((report) => inReportScope(report) && inDateRange(report.created_at, fromDate, toDate));
  const filteredReports = scopedReportRows.filter((report) => !duplicateIds.has(Number(report.id)));
  const duplicateReportsExcluded = scopedReportRows.filter((report) => duplicateIds.has(Number(report.id))).length;
  const activeAssignmentByReport = new Map();
  for (const assignment of assignments) if (Number(assignment.is_active) === 1) activeAssignmentByReport.set(Number(assignment.report_id), assignment);

  const reportHistory = new Map();
  for (const event of statusHistory) {
    const list = reportHistory.get(Number(event.report_id)) || [];
    list.push(event); reportHistory.set(Number(event.report_id), list);
  }
  const classifyAttempt = (assignment) => {
    if (assignment.collection_outcome === 'complete' || assignment.collection_outcome === 'partial') return assignment.collection_outcome;
    if (!assignment.collected_at) return 'unknown';
    const candidates = (reportHistory.get(Number(assignment.report_id)) || []).filter((item) => ['collected', 'partially_collected'].includes(item.action) && item.created_at);
    candidates.sort((a, b) => Math.abs(new Date(a.created_at) - new Date(assignment.collected_at)) - Math.abs(new Date(b.created_at) - new Date(assignment.collected_at)));
    if (candidates[0] && Math.abs(new Date(candidates[0].created_at) - new Date(assignment.collected_at)) <= 120_000) return candidates[0].action === 'partially_collected' ? 'partial' : 'complete';
    return 'unknown';
  };

  const scopedAssignments = assignments.filter((assignment) => {
    const report = byReportId.get(Number(assignment.report_id));
    return inReportScope(report) && !duplicateIds.has(Number(assignment.report_id)) &&
      (filters.includeDemo || (!Number(assignment.collector_is_demo) && !Number(assignment.team_is_demo) && !Number(assignment.organization_is_demo)));
  });
  const startedAttempts = scopedAssignments.filter((assignment) => assignment.collection_started_at && inDateRange(assignment.collection_started_at, fromDate, toDate));
  const completedAttempts = startedAttempts.filter((assignment) => ['complete', 'partial'].includes(classifyAttempt(assignment)));
  const fullAttempts = completedAttempts.filter((assignment) => classifyAttempt(assignment) === 'complete');
  const partialAttempts = completedAttempts.filter((assignment) => classifyAttempt(assignment) === 'partial');
  const successfulReportIds = new Set(fullAttempts.map((assignment) => Number(assignment.report_id)));
  for (const report of reports) {
    if (!inReportScope(report) || duplicateIds.has(Number(report.id))) continue;
    const hasRecordedCollection = scopedAssignments.some((assignment) => Number(assignment.report_id) === Number(report.id) && assignment.collected_at && inDateRange(assignment.collected_at, fromDate, toDate));
    if (['collected', 'resolved'].includes(report.status) && ((report.collected_at && inDateRange(report.collected_at, fromDate, toDate)) || hasRecordedCollection)) successfulReportIds.add(Number(report.id));
  }

  const validReceipts = receipts.filter((receipt) => {
    const report = byReportId.get(Number(receipt.report_id));
    return receipt.status === 'received' && inReportScope(report) && !duplicateIds.has(Number(receipt.report_id)) &&
      (filters.includeDemo || !Number(receipt.facility_is_demo)) && inDateRange(receipt.received_at, fromDate, toDate);
  });
  const validProcessingEvents = processingEvents.filter((event) => {
    const receipt = receipts.find((item) => Number(item.id) === Number(event.receipt_id));
    if (!receipt || receipt.status !== 'received') return false;
    const report = byReportId.get(Number(receipt.report_id));
    return inReportScope(report) && !duplicateIds.has(Number(receipt.report_id)) &&
      (filters.includeDemo || !Number(receipt.facility_is_demo)) && inDateRange(event.processed_at, fromDate, toDate);
  });

  const awaitingAssignment = filteredReports.filter((report) => report.verification_status === 'verified' && !activeAssignmentByReport.has(Number(report.id)) && !['resolved', 'rejected', 'cancelled'].includes(report.status));
  const unresolvedReports = filteredReports.filter((report) => ['submitted', 'under_review', 'assigned', 'in_progress', 'collected'].includes(report.status));
  const reopenedIds = new Set(statusHistory.filter((event) => event.action === 'reopened' && inDateRange(event.created_at, fromDate, toDate) && inReportScope(byReportId.get(Number(event.report_id))) && !duplicateIds.has(Number(event.report_id))).map((event) => Number(event.report_id)));
  const overdueReports = scopedAssignments.filter((assignment) => Number(assignment.is_active) === 1 && assignment.due_at && new Date(assignment.due_at) < now && inReportScope(byReportId.get(Number(assignment.report_id))) && !['resolved', 'rejected', 'cancelled'].includes(byReportId.get(Number(assignment.report_id))?.status));
  const measuredReceived = validReceipts.filter((receipt) => receipt.actual_weight_kg !== null && receipt.actual_weight_kg !== undefined).map((receipt) => receipt.actual_weight_kg);
  const measuredProcessed = validProcessingEvents.map((event) => event.actual_weight_kg);
  const estimated = filteredReports.filter((report) => report.estimated_weight_kg !== null && report.estimated_weight_kg !== undefined).map((report) => report.estimated_weight_kg);
  const resolved = filteredReports.filter((report) => report.status === 'resolved' && report.resolved_at);
  const resolutionMinutes = resolved.map((report) => (new Date(report.resolved_at) - new Date(report.created_at)) / 60_000).filter((duration) => Number.isFinite(duration) && duration >= 0);
  const reportSummary = computeSummaryMetrics(filteredReports);
  const statusCounts = new Map();
  for (const report of filteredReports) statusCounts.set(report.status, (statusCounts.get(report.status) || 0) + 1);

  const bucketMap = new Map();
  const bucket = (category, zone) => {
    const key = `${zone}\u0000${category}`;
    if (!bucketMap.has(key)) bucketMap.set(key, { category, zone, reports: 0, estimatedWeightKg: [], receipts: 0, receivedMeasuredKg: [], processingEvents: 0, processedMeasuredKg: [] });
    return bucketMap.get(key);
  };
  for (const report of filteredReports) {
    const row = bucket(report.category || 'Other', zoneOf(report));
    row.reports += 1;
    if (report.estimated_weight_kg !== null && report.estimated_weight_kg !== undefined) row.estimatedWeightKg.push(report.estimated_weight_kg);
  }
  for (const receipt of validReceipts) {
    const report = byReportId.get(Number(receipt.report_id)), row = bucket(report.category || 'Other', zoneOf(report));
    row.receipts += 1;
    if (receipt.actual_weight_kg !== null && receipt.actual_weight_kg !== undefined) row.receivedMeasuredKg.push(receipt.actual_weight_kg);
  }
  for (const event of validProcessingEvents) {
    const receipt = receipts.find((item) => Number(item.id) === Number(event.receipt_id)), report = byReportId.get(Number(receipt.report_id));
    const row = bucket(report.category || 'Other', zoneOf(report)); row.processingEvents += 1; row.processedMeasuredKg.push(event.actual_weight_kg);
  }
  const impactBreakdown = [...bucketMap.values()].map((row) => ({
    category: row.category, zone: row.zone, reports: row.reports,
    estimatedWeightKg: sumNullable(row.estimatedWeightKg), estimatedWeightSource: row.estimatedWeightKg.length ? 'citizen_reported_estimate' : null,
    receipts: row.receipts, receivedMeasuredKg: sumNullable(row.receivedMeasuredKg),
    processingEvents: row.processingEvents, processedMeasuredKg: sumNullable(row.processedMeasuredKg),
  })).sort((a, b) => a.zone.localeCompare(b.zone) || a.category.localeCompare(b.category));

  const zones = Object.keys(TNPCB_ZONES);
  const employees = workforce.employees.filter((employee) => filters.includeDemo || !Number(employee.is_demo));
  const teams = workforce.teams.filter((team) => filters.includeDemo || !Number(team.is_demo));
  const teamLoads = teams.map((team) => {
    const active = scopedAssignments.filter((assignment) => Number(assignment.team_id) === Number(team.id) && Number(assignment.is_active) === 1);
    return { teamId: team.id, name: team.name, zone: team.primary_zone, activeAssignments: active.length, capacity: Number(team.task_capacity) || 0, overdueAssignments: active.filter((assignment) => assignment.due_at && new Date(assignment.due_at) < now).length };
  });
  const collectionCompletionRate = startedAttempts.length ? Number((fullAttempts.length / startedAttempts.length * 100).toFixed(1)) : null;

  return {
    summary: {
      ...reportSummary,
      totalReports: filteredReports.length,
      pendingReports: filteredReports.filter((report) => ['submitted', 'under_review'].includes(report.status)).length,
      assignedReports: filteredReports.filter((report) => report.status === 'assigned').length,
      collectedReports: successfulReportIds.size,
      unresolvedReports: unresolvedReports.length,
      reportsSubmitted: filteredReports.length,
      awaitingAssignment: awaitingAssignment.length,
      collectionAttempts: startedAttempts.length,
      completeCollectionAttempts: fullAttempts.length,
      partialCollectionAttempts: partialAttempts.length,
      reportsWithPartialCollection: new Set(partialAttempts.map((a) => Number(a.report_id))).size,
      successfulCollectedReports: successfulReportIds.size,
      collectionAttemptsWithUnknownOutcome: Math.max(0, startedAttempts.length - completedAttempts.length),
      collectionCompletionRate,
      averageResolutionMinutes: resolutionMinutes.length ? Number((resolutionMinutes.reduce((sum, item) => sum + item, 0) / resolutionMinutes.length).toFixed(1)) : null,
      overdueReports: new Set(overdueReports.map((assignment) => Number(assignment.report_id))).size,
      reopenedReports: reopenedIds.size,
      duplicateReportsExcluded,
      facilityReceipts: validReceipts.length,
      facilityProcessingEvents: validProcessingEvents.length,
      receivedMeasuredKg: sumNullable(measuredReceived),
      receivedMeasuredCount: measuredReceived.length,
      processedMeasuredKg: sumNullable(measuredProcessed),
      processedMeasuredCount: measuredProcessed.length,
      estimatedWasteKg: sumNullable(estimated),
      estimatedWasteCount: estimated.length,
    },
    reportIds: filteredReports.map((report) => Number(report.id)),
    lifecycleBreakdown: [...statusCounts].map(([status, count]) => ({ status, count })).sort((a, b) => a.status.localeCompare(b.status)),
    categoryDistribution: computeCategoryDistribution(filteredReports),
    trends: computeReportingTrends(filteredReports, trend),
    priorityDistribution: [],
    reopenedReportIds: [...reopenedIds],
    impactBreakdown,
    zoneDistribution: [...new Set([...filteredReports.map(zoneOf), ...validReceipts.map((receipt) => zoneOf(byReportId.get(Number(receipt.report_id))))])].sort().map((zone) => ({ zone, reportCount: filteredReports.filter((report) => zoneOf(report) === zone).length })),
    workforceSummary: { activeEmployees: employees.filter((employee) => Number(employee.is_active) === 1).length, activeTeams: teams.filter((team) => Number(team.is_active) === 1).length, activeAssignments: scopedAssignments.filter((assignment) => Number(assignment.is_active) === 1).length, overdueAssignments: overdueReports.length, teamLoads },
    filterOptions: { zones, categories: [...new Set(reports.filter((report) => filters.includeDemo || !isDemo(report)).map((report) => report.category).filter(Boolean))].sort() },
    dataScope: { includesDemo: Boolean(filters.includeDemo), demoDefaultExcluded: true, timeZone: 'Asia/Kolkata', datePolicy: 'Local calendar date of each lifecycle event; date range endpoints inclusive.' },
  };
};
