import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  computeCategoryDistribution,
  computeCollectorPerformance,
  computeHotspotClusters,
  computePriorityDistribution,
  computeReportingTrends,
  computeSummaryMetrics,
  enrichReportWithLivePriority,
} from '../utils/analytics.js';
import {
  PRIORITY_CONFIG,
  PRIORITY_LEVELS,
  SEVERITY_LEVELS,
  calculatePriority,
  countNearbyUnresolved,
  getDefaultScoreForLevel,
  getEffectivePriority,
  getPriorityLevelForScore,
  haversineKm,
} from '../utils/priorityEngine.js';
import { ISSUE_CATEGORY_CONFIG } from '../utils/issueCategories.js';
import { generateAssignmentCode, generateQrDataUrl } from '../utils/qrCode.js';
import { getWorkerProfile, assertWorkerEligible } from '../utils/workforce.js';
import { withTransaction } from '../db/query.js';
import { findPotentialDuplicates, DUPLICATE_CONFIG } from '../utils/issueIntelligence.js';
import { aggregateOperationalAnalytics } from '../utils/operationalAnalytics.js';
import { TNPCB_ZONES } from '../utils/tnRegions.js';

const parseReportId = (raw) => {
  const reportId = Number.parseInt(raw, 10);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
  }
  return reportId;
};

const calculateReportPriority=async(db,report,{severityLevel,nearSensitiveLocation})=>{
  const rows=await selectAll(db,'SELECT id,category,status,latitude,longitude,created_at FROM waste_reports');
  const nearbyUnresolvedCount=countNearbyUnresolved(report,rows,PRIORITY_CONFIG.nearbyRadiusKm);
  const repeatedReportCount=rows.filter(r=>r.id!==report.id&&r.category===report.category&&r.status!=='rejected'&&Math.abs(new Date(r.created_at)-new Date(report.created_at))<=30*86400000&&haversineKm(Number(report.latitude),Number(report.longitude),Number(r.latitude),Number(r.longitude))<=PRIORITY_CONFIG.repeatedLocationRadiusKm).length;
  const facilities=await selectAll(db,"SELECT * FROM facilities WHERE status='operational' AND is_active=1 AND approval_status='approved' AND public_dropoff=1 AND verification_status='verified'");
  const nearPublicLocation=facilities.some(f=>{let accepted=[];try{accepted=JSON.parse(f.accepted_materials||'[]')}catch{}return accepted.includes(report.category)&&haversineKm(Number(report.latitude),Number(report.longitude),Number(f.latitude),Number(f.longitude))<=PRIORITY_CONFIG.publicLocationRadiusKm;});
  return calculatePriority({category:report.category,issueCategoryPriority:ISSUE_CATEGORY_CONFIG[report.issue_category]?.priority||null,estimatedWeightKg:report.estimated_weight_kg,createdAt:report.created_at,severityLevel,reportedSeverityLevel:report.reported_severity||'unassessed',nearSensitiveLocation,nearbyUnresolvedCount,repeatedReportCount,nearPublicLocation});
};

const getCollectorAvailability = (activeAssignments) => {
  if (activeAssignments >= 5) return 'high_load';
  if (activeAssignments >= 2) return 'busy';
  return 'available';
};

const ADMIN_REPORT_SELECT = `
  SELECT
    r.*,
    citizen.full_name AS citizen_name,
    citizen.email AS citizen_email,
    verifier.full_name AS verified_by_name,
    rejector.full_name AS rejected_by_name,
    collector.full_name AS assigned_collector_name,
    collector.email AS assigned_collector_email,
    dispatch_team.name AS assigned_team_name,
    dispatch_organization.name AS assigned_organization_name,
    assigner.full_name AS assigned_by_name,
    overrider.full_name AS priority_override_by_name,
    resolver.full_name AS resolved_by_name
  FROM waste_reports r
  LEFT JOIN users citizen ON citizen.id = r.citizen_id
  LEFT JOIN users verifier ON verifier.id = r.verified_by
  LEFT JOIN users rejector ON rejector.id = r.rejected_by
  LEFT JOIN users collector ON collector.id = r.assigned_collector_id
  LEFT JOIN report_assignments active_dispatch ON active_dispatch.id = (SELECT MAX(id) FROM report_assignments WHERE report_id=r.id)
  LEFT JOIN workforce_teams dispatch_team ON dispatch_team.id=active_dispatch.team_id
  LEFT JOIN organizations dispatch_organization ON dispatch_organization.id=active_dispatch.organization_id
  LEFT JOIN users assigner ON assigner.id = r.assigned_by
  LEFT JOIN users overrider ON overrider.id = r.priority_override_by
  LEFT JOIN users resolver ON resolver.id = r.resolved_by
`;

const mapAdminReport = (row, allRows = null, facilities = []) => {
  const priority = allRows
    ? enrichReportWithLivePriority(row, allRows, new Date(), facilities)
    : getEffectivePriority(row);

  return {
    id: row.id,
    citizenId: row.citizen_id,
    citizenName: row.citizen_name || 'Citizen',
    citizenEmail: row.citizen_email || '',
    category: row.category,
    issueCategory: row.issue_category || null,
    estimatedWeightKg: row.estimated_weight_kg ?? null,
    isDemo: Boolean(row.is_demo),
    district: row.district || '',
    ward: row.ward || '',
    reportedSeverity: row.reported_severity || 'unassessed',
    description: row.description,
    latitude: row.latitude,
    longitude: row.longitude,
    imagePath: row.image_path,
    status: row.status,
    verificationStatus: row.verification_status || 'pending',
    verifiedBy: row.verified_by ?? null,
    verifiedByName: row.verified_by_name || null,
    verifiedAt: row.verified_at || null,
    rejectionReason: row.rejection_reason || null,
    rejectedBy: row.rejected_by ?? null,
    rejectedByName: row.rejected_by_name || null,
    rejectedAt: row.rejected_at || null,
    severityLevel: row.severity_level || 'unassessed',
    nearSensitiveLocation: Boolean(row.near_sensitive_location),
    priority: {
      ...priority,
      overrideByName: row.priority_override_by_name || null,
    },
    assignedCollector: row.assigned_collector_id
      ? {
          id: row.assigned_collector_id,
          fullName: row.assigned_collector_name || 'Collector',
          email: row.assigned_collector_email || '',
          assignedByName: row.assigned_by_name || null,
          assignedAt: row.assigned_at || null,
        }
      : null,
    assignedTeamName: row.assigned_team_name || null,
    assignedOrganizationName: row.assigned_organization_name || null,
    collection: {
      startedAt: row.collection_started_at || null,
      collectedAt: row.collected_at || null,
      proofImagePath: row.proof_image_path || null,
      notes: row.collection_notes || null,
      resolvedAt: row.resolved_at || null,
      resolvedByName: row.resolved_by_name || null,
      resolutionNotes: row.resolution_notes || null,
      recollectionReason: row.recollection_reason || null,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const fetchCollectorSummaries = async (db) => {
  const rows = await selectAll(db,"SELECT id FROM users WHERE role='collector' ORDER BY full_name");
  return (await Promise.all(rows.map(({id})=>getWorkerProfile(db,id)))).filter(Boolean);
};

const recordStatusHistory = (db, { reportId, fromStatus, toStatus, action, note, performedBy }) => execute(db,
    `INSERT INTO report_status_history (
      report_id, from_status, to_status, action, note, performed_by
    ) VALUES (?, ?, ?, ?, ?, ?)`
  , [reportId, fromStatus, toStatus, action, note || null, performedBy]);

const fetchReportHistory = async (db, reportId) =>
  (await selectAll(db,
      `SELECT
         h.id,
         h.from_status,
         h.to_status,
         h.action,
         h.note,
         h.performed_by,
         h.created_at,
         u.full_name AS performed_by_name,
         u.role AS performed_by_role
       FROM report_status_history h
       LEFT JOIN users u ON u.id = h.performed_by
       WHERE h.report_id = ?
       ORDER BY h.created_at DESC, h.id DESC`
    , [reportId]))
    .map((row) => ({
      id: row.id,
      fromStatus: row.from_status,
      toStatus: row.to_status,
      action: row.action,
      note: row.note,
      performedBy: row.performed_by,
      performedByName: row.performed_by_name || 'Unknown',
      performedByRole: row.performed_by_role || 'user',
      createdAt: row.created_at,
    }));

const fetchAssignmentHistory = async (db, reportId) =>
  (await selectAll(db,
      `SELECT
         a.id,
         a.collector_id,
         c.full_name AS collector_name,
         a.assigned_by,
         u.full_name AS assigned_by_name,
         a.reason,
         a.team_id,
         a.organization_id,
         a.dispatch_instructions,
         a.due_at,
         a.acceptance_status,
         a.accepted_at,
         a.declined_at,
         a.decline_reason,
         team.name AS team_name,
         organization.name AS organization_name,
         a.verification_code,
         a.verified_by_collector_at,
         a.collection_started_at,
         a.proof_image_path,
         a.collection_notes,
         a.collected_at,
         a.resolution_decision,
         a.resolution_reason,
         a.resolved_at,
         a.is_active,
         a.created_at,
         a.ended_at
       FROM report_assignments a
       LEFT JOIN users c ON c.id = a.collector_id
       LEFT JOIN users u ON u.id = a.assigned_by
       LEFT JOIN workforce_teams team ON team.id = a.team_id
       LEFT JOIN organizations organization ON organization.id = a.organization_id
       WHERE a.report_id = ?
       ORDER BY a.created_at DESC, a.id DESC`
    , [reportId]))
    .map((row) => ({
      id: row.id,
      collectorId: row.collector_id,
      collectorName: row.collector_name || 'Collector',
      assignedBy: row.assigned_by,
      assignedByName: row.assigned_by_name || 'Admin',
      reason: row.reason || null,
      teamId: row.team_id || null,
      teamName: row.team_name || null,
      organizationId: row.organization_id || null,
      organizationName: row.organization_name || null,
      dispatchInstructions: row.dispatch_instructions || row.reason || null,
      dueAt: row.due_at || null,
      acceptanceStatus: row.acceptance_status || 'accepted',
      acceptedAt: row.accepted_at || null,
      declinedAt: row.declined_at || null,
      declineReason: row.decline_reason || null,
      verificationCode: row.verification_code || null,
      verifiedByCollectorAt: row.verified_by_collector_at || null,
      collectionStartedAt: row.collection_started_at || null,
      proofImagePath: row.proof_image_path || null,
      collectionNotes: row.collection_notes || null,
      collectedAt: row.collected_at || null,
      resolutionDecision: row.resolution_decision || null,
      resolutionReason: row.resolution_reason || null,
      resolvedAt: row.resolved_at || null,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      endedAt: row.ended_at || null,
    }));

const fetchFullAdminReport = async (db, reportId) => {
  const row = await selectOne(db,`${ADMIN_REPORT_SELECT} WHERE r.id = ?`,[reportId]);
  if (!row) {
    throw new AppError('Report not found.', 404, 'NOT_FOUND');
  }
  const allRowsForProximity = await selectAll(db,`SELECT id, category, status, latitude, longitude, created_at FROM waste_reports`);
  const facilities = await selectAll(db,"SELECT * FROM facilities WHERE status='operational' AND is_active=1 AND approval_status='approved' AND public_dropoff=1 AND verification_status='verified'");
  const hotspots = computeHotspotClusters(allRowsForProximity, new Map(), { radiusKm: PRIORITY_CONFIG.nearbyRadiusKm, minReports: 2 });
  const hotspotMembership = hotspots.find((cluster) => cluster.reportIds.includes(reportId)) || null;
  const assignmentHistory = await fetchAssignmentHistory(db, reportId);
  const activeAssignment = assignmentHistory.find((a) => a.isActive) || null;
  const assignmentQr = activeAssignment?.verificationCode
    ? {
        code: activeAssignment.verificationCode,
        dataUrl: await generateQrDataUrl(activeAssignment.verificationCode),
        verifiedByCollectorAt: activeAssignment.verifiedByCollectorAt || null,
      }
    : null;

  return {
    ...mapAdminReport(row, allRowsForProximity, facilities),
    assignmentQr,
    hotspotMembership,
    statusHistory: await fetchReportHistory(db, reportId),
    assignmentHistory,
  };
};

export const getAdminDashboard = async (_req, res, next) => {
  try {
    const db = getDatabase();
    const allRows = await selectAll(db,`${ADMIN_REPORT_SELECT} ORDER BY r.created_at DESC, r.id DESC`);
    const facilities = await selectAll(db,"SELECT * FROM facilities WHERE is_demo=0 AND status='operational' AND is_active=1 AND approval_status='approved' AND public_dropoff=1 AND verification_status='verified'");
    const reports = allRows.filter((row)=>Number(row.is_demo)===0).map((row)=>mapAdminReport(row,allRows,facilities));

    const summary = {
      totalReports: reports.length,
      awaitingReview: reports.filter(
        (r) => r.status === 'submitted' || r.status === 'under_review'
      ).length,
      assignedReports: reports.filter((r) => r.status === 'assigned').length,
      collectedAwaitingResolution: reports.filter((r) => r.status === 'collected').length,
      resolvedReports: reports.filter((r) => r.status === 'resolved').length,
      rejectedReports: reports.filter((r) => r.status === 'rejected').length,
      verifiedAwaitingAssignment: reports.filter(
        (r) => r.verificationStatus === 'verified' && r.status === 'under_review'
      ).length,
      highPriorityCount: reports.filter(
        (r) =>
          (r.priority.level === 'high' || r.priority.level === 'critical') &&
          r.status !== 'resolved' &&
          r.status !== 'rejected'
      ).length,
    };

    const recentReports = reports.slice(0, 6);

    const highPriorityReports = reports
      .filter(
        (r) =>
          (r.priority.level === 'high' || r.priority.level === 'critical') &&
          r.status !== 'resolved' &&
          r.status !== 'rejected'
      )
      .sort((a, b) => b.priority.score - a.priority.score || b.id - a.id)
      .slice(0, 5);

    const awaitingAssignmentReports = reports
      .filter((r) => r.verificationStatus === 'verified' && r.status === 'under_review')
      .sort((a, b) => b.priority.score - a.priority.score || a.id - b.id)
      .slice(0, 5);

    const collectors = await fetchCollectorSummaries(db);
    const facilityOperations = await selectOne(db,`SELECT
      SUM(CASE WHEN is_active=1 AND status='operational' THEN 1 ELSE 0 END) available,
      SUM(CASE WHEN status='closed' THEN 1 ELSE 0 END) temporarilyClosed,
      SUM(CASE WHEN is_active=1 AND capacity_kg IS NULL THEN 1 ELSE 0 END) unknownCapacity,
      SUM(CASE WHEN is_active=1 AND capacity_available_kg IS NULL THEN 1 ELSE 0 END) unknownAvailability,
      SUM(CASE WHEN is_active=1 AND capacity_available_kg<=0 THEN 1 ELSE 0 END) limitedCapacity
      FROM facilities WHERE is_demo=0`);
    const pendingReceiptConfirmations = (await selectOne(db,`SELECT COUNT(*) n FROM waste_reports r JOIN report_assignments a ON a.report_id=r.id AND a.is_active=1 WHERE r.is_demo=0 AND r.status='collected' AND NOT EXISTS(SELECT 1 FROM facility_receipts fr WHERE fr.assignment_id=a.id)`)).n;
    const receiptQuantities = await selectOne(db,`SELECT SUM(fr.actual_weight_kg) receivedKg FROM facility_receipts fr JOIN facilities f ON f.id=fr.facility_id JOIN waste_reports r ON r.id=fr.report_id WHERE fr.status='received' AND f.is_demo=0 AND r.is_demo=0`);
    const processingQuantities = await selectOne(db,`SELECT SUM(pe.actual_weight_kg) processedKg FROM facility_processing_events pe JOIN facility_receipts fr ON fr.id=pe.receipt_id JOIN facilities f ON f.id=fr.facility_id JOIN waste_reports r ON r.id=fr.report_id WHERE fr.status='received' AND f.is_demo=0 AND r.is_demo=0`);

    res.status(200).json({
      summary,
      recentReports,
      highPriorityReports,
      awaitingAssignmentReports,
      collectors,
      facilityOperations,
      pendingReceiptConfirmations,
      receiptQuantities: { receivedKg: receiptQuantities.receivedKg ?? null, processedKg: processingQuantities.processedKg ?? null },
      priorityConfig: PRIORITY_CONFIG,
    });
  } catch (error) {
    next(error);
  }
};

export const listAdminReports = async (req, res, next) => {
  try {
    const db = getDatabase();
    const {
      search = '',
      status = '',
      category = '',
      priority = '',
      verification = '',
      sort = 'newest',
    } = req.query;

    const allRows = await selectAll(db,`${ADMIN_REPORT_SELECT} ORDER BY r.created_at DESC, r.id DESC`);
    const facilities=await selectAll(db,"SELECT * FROM facilities WHERE status='operational' AND is_active=1 AND approval_status='approved' AND public_dropoff=1 AND verification_status='verified'");
    let reports = allRows.map((row) => mapAdminReport(row, allRows, facilities));

    const queryText = String(search).trim().toLowerCase();
    if (queryText) {
      reports = reports.filter(
        (r) =>
          String(r.id).includes(queryText) ||
          r.category.toLowerCase().includes(queryText) ||
          r.description.toLowerCase().includes(queryText) ||
          r.citizenName.toLowerCase().includes(queryText) ||
          (r.assignedCollector?.fullName || '').toLowerCase().includes(queryText)
      );
    }

    if (status && status !== 'all') {
      reports = reports.filter((r) => r.status === status);
    }

    if (category && category !== 'all') {
      reports = reports.filter((r) => r.category === category);
    }

    if (priority && priority !== 'all') {
      reports = reports.filter((r) => r.priority.level === priority);
    }

    if (verification && verification !== 'all') {
      reports = reports.filter((r) => r.verificationStatus === verification);
    }

    switch (sort) {
      case 'oldest':
        reports.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
        break;
      case 'priority_desc':
        reports.sort((a, b) => b.priority.score - a.priority.score || b.id - a.id);
        break;
      case 'priority_asc':
        reports.sort((a, b) => a.priority.score - b.priority.score || a.id - b.id);
        break;
      case 'newest':
      default:
        reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
        break;
    }

    res.status(200).json({
      reports,
      priorityConfig: PRIORITY_CONFIG,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminReportById = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const db = getDatabase();
    const report = await fetchFullAdminReport(db, reportId);
    res.status(200).json({
      report,
      priorityConfig: PRIORITY_CONFIG,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminAnalytics = async (req, res, next) => {
  try {
    const db = getDatabase();
    const trend = req.query.trend === 'weekly' ? 'weekly' : 'daily';
    const {district='',zone=district,category='',fromDate='',toDate=''}=req.query;
    const includeDemo = req.query.includeDemo === 'true';
    const hotspotRadiusKm=Math.min(50,Math.max(0.1,Number(req.query.radiusKm)||PRIORITY_CONFIG.nearbyRadiusKm));
    const hotspotMinReports=Math.min(100,Math.max(2,Number(req.query.minReports)||2));
    const validDate = (value) => { if (!value) return true; if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00Z`); return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value; };
    if (![fromDate,toDate].every(validDate) || (fromDate && toDate && fromDate > toDate)) throw new AppError('Date filters must be valid YYYY-MM-DD dates and start before end.',400,'VALIDATION_ERROR');
    const [reports,assignments,receipts,processingEvents,statusHistory,relationships,employees,teams]=await Promise.all([
      selectAll(db,`SELECT r.*, r.is_demo AS report_is_demo FROM waste_reports r`),
      selectAll(db,`SELECT a.*, wp.is_demo AS collector_is_demo, wt.is_demo AS team_is_demo, o.is_demo AS organization_is_demo FROM report_assignments a LEFT JOIN worker_profiles wp ON wp.user_id=a.collector_id LEFT JOIN workforce_teams wt ON wt.id=a.team_id LEFT JOIN organizations o ON o.id=a.organization_id`),
      selectAll(db,`SELECT fr.*, f.is_demo AS facility_is_demo FROM facility_receipts fr JOIN facilities f ON f.id=fr.facility_id`),
      selectAll(db,'SELECT * FROM facility_processing_events'),
      selectAll(db,'SELECT report_id,action,created_at FROM report_status_history'),
      selectAll(db,'SELECT report_id,related_report_id,relationship_type,status FROM report_relationships'),
      selectAll(db,'SELECT user_id AS id,is_active,is_demo FROM worker_profiles'),
      selectAll(db,'SELECT id,name,primary_zone,task_capacity,is_active,is_demo FROM workforce_teams'),
    ]);
    const workforce={ employees, teams };
    const filters={zone:zone||'',category:category||'',fromDate,toDate,includeDemo};
    const scopedZone=zone && Object.keys(TNPCB_ZONES).find((item)=>item.toLocaleLowerCase('en')===zone.toLocaleLowerCase('en'));
    if(zone && !scopedZone && !Object.values(TNPCB_ZONES).flat().some((item)=>item.toLocaleLowerCase('en')===zone.toLocaleLowerCase('en'))) throw new AppError('Unknown zone filter.',400,'VALIDATION_ERROR');
    if(scopedZone) filters.zone=scopedZone;
    else if(zone) filters.zone=Object.entries(TNPCB_ZONES).find(([, districts])=>districts.some((item)=>item.toLocaleLowerCase('en')===zone.toLocaleLowerCase('en')))?.[0] || zone;
    const operational=aggregateOperationalAnalytics({reports,assignments,receipts,processingEvents,statusHistory,workforce,relationships,filters,trend});
    const rawReports=reports.filter((report)=>operational.reportIds.includes(Number(report.id)));
    const allReports=reports;
    const facilities=await selectAll(db,"SELECT * FROM facilities WHERE status='operational' AND is_active=1 AND approval_status='approved' AND public_dropoff=1 AND verification_status='verified'");
    const enrichedById=new Map();
    const enrichedReports=rawReports.map((row)=>{const priority=enrichReportWithLivePriority(row,allReports,new Date(),facilities); const item={id:row.id,status:row.status,category:row.category,priority};enrichedById.set(row.id,item);return item;});
    const collectors=await selectAll(db,`SELECT u.id,u.full_name,u.email FROM users u LEFT JOIN worker_profiles wp ON wp.user_id=u.id WHERE u.role='collector' AND u.status='active' AND (?=1 OR wp.is_demo IS NULL OR wp.is_demo=0) ORDER BY u.full_name ASC`,[includeDemo?1:0]);
    const summary={...operational.summary};
    summary.criticalPriorityReports=enrichedReports.filter((r)=>r.priority.level==='critical'&&!['resolved','rejected','cancelled'].includes(r.status)).length;
    summary.highPriorityReports=enrichedReports.filter((r)=>r.priority.level==='high'&&!['resolved','rejected','cancelled'].includes(r.status)).length;
    operational.priorityDistribution=computePriorityDistribution(enrichedReports);
    const hotspots=computeHotspotClusters(rawReports,enrichedById,{radiusKm:hotspotRadiusKm,minReports:hotspotMinReports});
    const dismissedPairs=new Set((await selectAll(db,"SELECT report_id,related_report_id FROM report_relationships WHERE status='dismissed'")).map((r)=>[r.report_id,r.related_report_id].sort((a,b)=>a-b).join(':')));
    const duplicatePairs=new Set();for(const report of rawReports){for(const suggestion of findPotentialDuplicates(report,rawReports)){const pair=[report.id,suggestion.reportId].sort((a,b)=>a-b).join(':');if(!dismissedPairs.has(pair))duplicatePairs.add(pair);}}
    const districtCounts=new Map();for(const row of rawReports){const key=row.district||'Unknown';districtCounts.set(key,(districtCounts.get(key)||0)+1);}
    const statusCounts=new Map();for(const row of rawReports)statusCounts.set(row.status,(statusCounts.get(row.status)||0)+1);
    const recentHighPriorityReports=rawReports.map(row=>({row,priority:enrichedById.get(row.id)?.priority})).filter(x=>x.priority&&['high','critical'].includes(x.priority.level)&&!['resolved','rejected','cancelled'].includes(x.row.status)).sort((a,b)=>b.priority.score-a.priority.score).slice(0,8).map(({row,priority})=>({id:row.id,category:row.category,district:row.district||'',status:row.status,priority}));
    const analyticsAssignments=assignments.filter((assignment)=>operational.reportIds.includes(Number(assignment.report_id))&&(includeDemo||(!Number(assignment.collector_is_demo)&&!Number(assignment.team_is_demo)&&!Number(assignment.organization_is_demo))));
    const collectorPerformance = computeCollectorPerformance(collectors, rawReports, analyticsAssignments);

    const categoryDistribution=operational.categoryDistribution;
    const trends=operational.trends;
    res.status(200).json({
      summary,
      operational:{...operational,summary},
      issueIntelligence:{potentialDuplicatePairs:duplicatePairs.size,activeHotspots:hotspots.length,recentHighPriorityReports,districtDistribution:[...districtCounts].map(([district,count])=>({district,count})).sort((a,b)=>b.count-a.count),statusDistribution:[...statusCounts].map(([status,count])=>({status,count})).sort((a,b)=>b.count-a.count),duplicateConfig:DUPLICATE_CONFIG,filters:{district:zone,category,fromDate,toDate,includeDemo}},
      categoryDistribution,
      priorityDistribution:operational.priorityDistribution,
      trends: {
        granularity: trend,
        points: trends,
      },
      hotspots: {
        radiusKm: hotspotRadiusKm,
        minReports: hotspotMinReports,
        clusters: hotspots,
      },
      collectorPerformance,
      lifecycleBreakdown:operational.lifecycleBreakdown,
      impactBreakdown:operational.impactBreakdown,
      workforceSummary:operational.workforceSummary,
      filterOptions:operational.filterOptions,
      dataScope:operational.dataScope,
      priorityConfig: PRIORITY_CONFIG,
    });
  } catch (error) {
    next(error);
  }
};

export const listCollectors = async (_req, res, next) => {
  try {
    const db = getDatabase();
    res.status(200).json({
      collectors: await fetchCollectorSummaries(db),
    });
  } catch (error) {
    next(error);
  }
};

export const startReportReview = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      if (existing.status !== 'submitted') {
        throw new AppError(
          `Cannot start review when report status is "${existing.status}". Only submitted reports can move to under review.`,
          409,
          'INVALID_TRANSITION'
        );
      }

      const nowIso = new Date().toISOString();
      await execute(db,
        `UPDATE waste_reports
         SET status = 'under_review', updated_at = ?
         WHERE id = ?`
      , [nowIso, reportId]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: existing.status,
        toStatus: 'under_review',
        action: 'review_started',
        note: typeof req.body?.note === 'string' && req.body.note.trim()
          ? req.body.note.trim()
          : 'Admin started reviewing this report.',
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Report is now under review.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const verifyReport = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      if (existing.status !== 'under_review') {
        throw new AppError(
          'Only reports currently under review can be verified. Start reviewing the report first.',
          409,
          'INVALID_TRANSITION'
        );
      }

      if (existing.verification_status === 'verified') {
        throw new AppError('This report has already been verified.', 409, 'ALREADY_VERIFIED');
      }

      const severityLevel =
        req.body?.severityLevel && SEVERITY_LEVELS.includes(req.body.severityLevel)
          ? req.body.severityLevel
          : existing.severity_level || 'unassessed';

      const nearSensitiveLocation =
        req.body?.nearSensitiveLocation !== undefined
          ? Boolean(req.body.nearSensitiveLocation)
          : Boolean(existing.near_sensitive_location);

      const calculated = await calculateReportPriority(db,existing,{severityLevel,nearSensitiveLocation});

      const nowIso = new Date().toISOString();
      await execute(db,
        `UPDATE waste_reports
         SET verification_status = 'verified',
             verified_by = ?,
             verified_at = ?,
             severity_level = ?,
             near_sensitive_location = ?,
             priority_score = ?,
             priority_level = ?,
             priority_factors = ?,
             updated_at = ?
         WHERE id = ?`
      , [
        req.user.id,
        nowIso,
        severityLevel,
        nearSensitiveLocation ? 1 : 0,
        calculated.score,
        calculated.level,
        JSON.stringify(calculated.factors),
        nowIso,
        reportId
      ]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: existing.status,
        toStatus: existing.status,
        action: 'verified',
        note:
          typeof req.body?.note === 'string' && req.body.note.trim()
            ? req.body.note.trim()
            : `Report verified (rule-based score: ${calculated.score}/100, ${calculated.level}).`,
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Report verified successfully. It is now eligible for collector assignment.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const rejectReport = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (reason.length < 5) {
      throw new AppError(
        'Please provide a rejection reason of at least 5 characters.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      if (!['submitted', 'under_review'].includes(existing.status)) {
        throw new AppError(
          `Cannot reject a report when status is "${existing.status}".`,
          409,
          'INVALID_TRANSITION'
        );
      }

      const nowIso = new Date().toISOString();
      await execute(db,
        `UPDATE waste_reports
         SET status = 'rejected',
             verification_status = 'rejected',
             rejection_reason = ?,
             rejected_by = ?,
             rejected_at = ?,
             updated_at = ?
         WHERE id = ?`
      , [reason, req.user.id, nowIso, nowIso, reportId]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: existing.status,
        toStatus: 'rejected',
        action: 'rejected',
        note: reason,
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Report rejected.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const updateReportPriority = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      const severityLevel = req.body?.severityLevel ?? existing.severity_level ?? 'unassessed';
      if (!SEVERITY_LEVELS.includes(severityLevel)) {
        throw new AppError('Invalid severity level.', 400, 'VALIDATION_ERROR');
      }

      const nearSensitiveLocation =
        req.body?.nearSensitiveLocation !== undefined
          ? Boolean(req.body.nearSensitiveLocation)
          : Boolean(existing.near_sensitive_location);

      const calculated = await calculateReportPriority(db,existing,{severityLevel,nearSensitiveLocation});

      const clearOverride = Boolean(req.body?.clearOverride);
      const nowIso = new Date().toISOString();

      if (clearOverride) {
        await execute(db,
          `UPDATE waste_reports
           SET severity_level = ?,
               near_sensitive_location = ?,
               priority_score = ?,
               priority_level = ?,
               priority_factors = ?,
               priority_override_score = NULL,
               priority_override_level = NULL,
               priority_override_reason = NULL,
               priority_override_by = NULL,
               priority_override_at = NULL,
               updated_at = ?
           WHERE id = ?`
        , [
          severityLevel,
          nearSensitiveLocation ? 1 : 0,
          calculated.score,
          calculated.level,
          JSON.stringify(calculated.factors),
          nowIso,
          reportId
        ]);
      } else {
        await execute(db,
          `UPDATE waste_reports
           SET severity_level = ?,
               near_sensitive_location = ?,
               priority_score = ?,
               priority_level = ?,
               priority_factors = ?,
               updated_at = ?
           WHERE id = ?`
        , [
          severityLevel,
          nearSensitiveLocation ? 1 : 0,
          calculated.score,
          calculated.level,
          JSON.stringify(calculated.factors),
          nowIso,
          reportId
        ]);
      }

      await recordStatusHistory(db, {
        reportId,
        fromStatus: existing.status,
        toStatus: existing.status,
        action: 'priority_updated',
        note: `Updated priority factors (severity: ${severityLevel}, sensitive location: ${nearSensitiveLocation ? 'yes' : 'no'}). Calculated score: ${calculated.score}/100 (${calculated.level}).`,
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Priority score recalculated.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const overrideReportPriority = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (reason.length < 5) {
      throw new AppError(
        'Please provide a reason (at least 5 characters) to override the priority.',
        400,
        'VALIDATION_ERROR'
      );
    }

    let overrideLevel =
      typeof req.body?.overrideLevel === 'string' ? req.body.overrideLevel.trim().toLowerCase() : '';
    let overrideScore =
      req.body?.overrideScore !== undefined && req.body?.overrideScore !== '' && req.body?.overrideScore !== null
        ? Number(req.body.overrideScore)
        : null;

    if (overrideScore !== null) {
      if (!Number.isFinite(overrideScore) || overrideScore < 0 || overrideScore > 100) {
        throw new AppError('Override score must be between 0 and 100.', 400, 'VALIDATION_ERROR');
      }
      overrideScore = Math.round(overrideScore);
      if (!overrideLevel) {
        overrideLevel = getPriorityLevelForScore(overrideScore);
      }
    }

    if (!PRIORITY_LEVELS.includes(overrideLevel)) {
      throw new AppError('Please choose a valid priority level (low, medium, high, critical).', 400, 'VALIDATION_ERROR');
    }

    if (overrideScore === null) {
      overrideScore = getDefaultScoreForLevel(overrideLevel);
    }

    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      const nowIso = new Date().toISOString();
      await execute(db,
        `UPDATE waste_reports
         SET priority_override_score = ?,
             priority_override_level = ?,
             priority_override_reason = ?,
             priority_override_by = ?,
             priority_override_at = ?,
             updated_at = ?
         WHERE id = ?`
      , [overrideScore, overrideLevel, reason, req.user.id, nowIso, nowIso, reportId]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: existing.status,
        toStatus: existing.status,
        action: 'priority_overridden',
        note: `Priority overridden to ${overrideLevel} (${overrideScore}/100). Reason: ${reason}`,
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Priority override saved.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const assignReportCollector = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const collectorId = Number.parseInt(req.body?.collectorId, 10);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Number.isInteger(collectorId) || collectorId <= 0) {
      throw new AppError('Please select a valid collector.', 400, 'VALIDATION_ERROR');
    }

    const db = getDatabase();

    const wasReassigned = await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      if (existing.verification_status !== 'verified') {
        throw new AppError(
          'Reports must be verified by an admin before assigning a collector.',
          409,
          'VERIFICATION_REQUIRED'
        );
      }

      if (!['under_review', 'assigned'].includes(existing.status)) {
        throw new AppError(
          `Cannot assign a collector when report status is "${existing.status}".`,
          409,
          'INVALID_TRANSITION'
        );
      }

      const collector = await selectOne(db,`SELECT id, full_name, email, role, status FROM users WHERE id = ?`,[collectorId]);

      if (!collector || collector.role !== 'collector' || collector.status !== 'active') throw new AppError('Selected user is not an active collector.', 400, 'INVALID_COLLECTOR');
      const workerProfile = await assertWorkerEligible(db,collectorId,existing);

      const isReassignment =
        existing.assigned_collector_id !== null &&
        existing.assigned_collector_id !== undefined &&
        existing.assigned_collector_id !== collectorId;

      if (existing.assigned_collector_id === collectorId) {
        throw new AppError('This collector is already assigned to the report.', 409, 'ALREADY_ASSIGNED');
      }

      if (isReassignment && reason.length < 5) {
        throw new AppError(
          'Please provide a reason (at least 5 characters) when reassigning a report.',
          400,
          'VALIDATION_ERROR'
        );
      }

      const nowIso = new Date().toISOString();

      // End any active previous assignment
      await execute(db,
        `UPDATE report_assignments
         SET is_active = 0, ended_at = ?, invalidated_at = ?, invalidation_reason = ?
         WHERE report_id = ? AND is_active = 1`
      , [nowIso, nowIso, 'Assignment was reassigned by an administrator.', reportId]);

      // Insert new active assignment record with unique QR verification reference
      const verificationCode = generateAssignmentCode(reportId);
      await execute(db,
        `INSERT INTO report_assignments (
          report_id, collector_id, assigned_by, reason, verification_code, is_active, created_at,
          team_id, organization_id
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
      , [reportId, collectorId, req.user.id, reason || null, verificationCode, nowIso, workerProfile.teamId, workerProfile.organizationId]);

      await execute(db,
        `UPDATE waste_reports
         SET assigned_collector_id = ?,
             assigned_by = ?,
             assigned_at = ?,
             collection_started_at = NULL,
             recollection_reason = NULL,
             status = 'assigned',
             updated_at = ?
         WHERE id = ?`
      , [collectorId, req.user.id, nowIso, nowIso, reportId]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: existing.status,
        toStatus: 'assigned',
        action: isReassignment ? 'reassigned' : 'assigned',
        note: isReassignment
          ? `Reassigned to ${collector.full_name}. Reason: ${reason}`
          : `Assigned to ${collector.full_name}.${reason ? ` Note: ${reason}` : ''}`,
        performedBy: req.user.id,
      });

      return isReassignment;
    });

    res.status(200).json({
      message: wasReassigned
        ? 'Report reassigned to collector.'
        : 'Report assigned to collector.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const resolveReport = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      if (existing.status !== 'collected') {
        throw new AppError(
          `Only collected reports can be verified and resolved. Current status is "${existing.status}".`,
          409,
          'INVALID_TRANSITION'
        );
      }

      const nowIso = new Date().toISOString();

      await execute(db,
        `UPDATE waste_reports
         SET status = 'resolved',
             resolved_at = ?,
             resolved_by = ?,
             resolution_notes = ?,
             recollection_reason = NULL,
             updated_at = ?
         WHERE id = ?`
      , [nowIso, req.user.id, notes || null, nowIso, reportId]);

      await execute(db,
        `UPDATE report_assignments
         SET resolution_decision = 'approved',
             resolution_reason = ?,
             resolved_by = ?,
             resolved_at = ?
         WHERE report_id = ? AND is_active = 1`
      , [notes || 'Collection verified and approved.', req.user.id, nowIso, reportId]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: 'collected',
        toStatus: 'resolved',
        action: 'resolved',
        note: notes || 'Admin verified collection proof and marked report resolved.',
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Collection approved and report marked as Resolved.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const requestRecollection = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (reason.length < 5) {
      throw new AppError(
        'Please provide a reason (at least 5 characters) to request another collection attempt.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const db = getDatabase();

    await withTransaction(db, async () => {
      const existing = await selectOne(db,'SELECT * FROM waste_reports WHERE id = ?',[reportId]);
      if (!existing) {
        throw new AppError('Report not found.', 404, 'NOT_FOUND');
      }

      if (existing.status !== 'collected') {
        throw new AppError(
          `Can only request another collection attempt for collected reports. Current status is "${existing.status}".`,
          409,
          'INVALID_TRANSITION'
        );
      }

      const nowIso = new Date().toISOString();

      // Close previous attempt while preserving its proof image and notes in history
      await execute(db,
        `UPDATE report_assignments
         SET resolution_decision = 'recollection_requested',
             resolution_reason = ?,
             resolved_by = ?,
             resolved_at = ?,
             is_active = 0,
             ended_at = ?
         WHERE report_id = ? AND is_active = 1`
      , [reason, req.user.id, nowIso, nowIso, reportId]);

      // Open a new active assignment attempt for the same collector with a fresh QR reference
      if (existing.assigned_collector_id) {
        const verificationCode = generateAssignmentCode(reportId);
        await execute(db,
          `INSERT INTO report_assignments (
            report_id, collector_id, assigned_by, reason, verification_code, is_active, created_at
          ) VALUES (?, ?, ?, ?, ?, 1, ?)`
        , [
          reportId,
          existing.assigned_collector_id,
          req.user.id,
          `Recollection requested: ${reason}`,
          verificationCode,
          nowIso
        ]);
      }

      await execute(db,
        `UPDATE waste_reports
         SET status = 'assigned',
             collection_started_at = NULL,
             collected_at = NULL,
             proof_image_path = NULL,
             collection_notes = NULL,
             recollection_reason = ?,
             updated_at = ?
         WHERE id = ?`
      , [reason, nowIso, reportId]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: 'collected',
        toStatus: 'assigned',
        action: 'recollection_requested',
        note: `Another collection attempt requested. Reason: ${reason}`,
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Another collection attempt has been requested.',
      report: await fetchFullAdminReport(db, reportId),
    });
  } catch (error) {
    next(error);
  }
};

export const reopenReport = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 5) throw new AppError('Please provide a reason to reopen this report (at least 5 characters).', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    await withTransaction(db, async () => {
      const current = await selectOne(db,'SELECT status FROM waste_reports WHERE id=?',[reportId]);
      if (!current) throw new AppError('Report not found.', 404, 'NOT_FOUND');
      if (current.status !== 'resolved') throw new AppError(`Only resolved reports can be reopened. Current status is "${current.status}".`, 409, 'INVALID_TRANSITION');
      const now = new Date().toISOString();
      await execute(db,"UPDATE waste_reports SET status='under_review',resolved_at=NULL,resolved_by=NULL,resolution_notes=NULL,assigned_collector_id=NULL,collection_started_at=NULL,updated_at=? WHERE id=?",[now, reportId]);
      await execute(db,"UPDATE report_assignments SET is_active=0,ended_at=?,invalidated_at=?,invalidation_reason='Report reopened for review.' WHERE report_id=? AND is_active=1",[now, now, reportId]);
      await recordStatusHistory(db, { reportId, fromStatus: current.status, toStatus: 'under_review', action: 'reopened', note: reason, performedBy: req.user.id });
    });
    res.status(200).json({ message: 'Report reopened for review.', report: await fetchFullAdminReport(db, reportId) });
  } catch (error) { next(error); }
};
