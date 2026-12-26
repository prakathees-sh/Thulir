import { env } from '../config/env.js';
import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import { removeUploadedFileQuietly } from '../middleware/uploadMiddleware.js';
import { calculatePriority, getDefaultScoreForLevel } from '../utils/priorityEngine.js';
import { getFileSha256, recordImageUpload } from './imageReviewController.js';
import { ISSUE_CATEGORY_CONFIG, isIssueCategory } from '../utils/issueCategories.js';

export const ALLOWED_CATEGORIES = [
  'Plastic Waste',
  'Organic Waste',
  'Electronic Waste',
  'Construction Waste',
  'Hazardous Waste',
  'Mixed Waste',
  'Other',
];

const PUBLIC_HISTORY_LABELS = new Map([
  ['submitted', 'Report submitted'],
  ['review_started', 'Review started'],
  ['verified', 'Report verified'],
  ['rejected', 'Report rejected'],
  ['assigned', 'Assigned for collection'],
  ['reassigned', 'Reassigned for collection'],
  ['collection_started', 'Collection started'],
  ['collected', 'Waste collected (awaiting verification)'],
  ['partially_collected', 'Partially collected; remaining waste needs attention'],
  ['collection_blocked', 'Collection blocked'],
  ['recollection_requested', 'Additional collection requested'],
  ['resolved', 'Report resolved'],
  ['reopened', 'Report reopened for review'],
  ['collection_disputed', 'Citizen disputed collection completion'],
]);

const fetchPublicStatusHistory = async (db, reportId) =>
  (await selectAll(db,
      `SELECT h.id, h.to_status, h.action, h.note, h.performed_by, u.full_name AS performed_by_name, h.created_at
       FROM report_status_history h
       JOIN users u ON u.id = h.performed_by
       WHERE h.report_id = ?
       ORDER BY h.created_at ASC, h.id ASC`, [reportId]))
    .filter((row) => PUBLIC_HISTORY_LABELS.has(row.action))
    .map((row) => ({
      id: row.id,
      status: row.to_status,
      action: row.action,
      label: PUBLIC_HISTORY_LABELS.get(row.action),
      note: ['partially_collected', 'collection_blocked', 'reopened', 'collection_disputed'].includes(row.action) ? row.note || null : null,
      performedBy: row.performed_by,
      performedByName: row.performed_by_name,
      createdAt: row.created_at,
    }));

const toReportResponse = (row) => ({
  id: row.id,
  citizenId: row.citizen_id,
  category: row.category,
  issueCategory: row.issue_category || null,
  estimatedWeightKg: row.estimated_weight_kg ?? null,
    reportedSeverity: row.reported_severity || 'unassessed',
    isDemo: Boolean(row.is_demo),
  description: row.description,
  latitude: row.latitude,
  longitude: row.longitude,
  imagePath: row.image_path,
  status: row.status,
  verificationStatus: row.verification_status || 'pending',
  rejectionReason: row.rejection_reason || null,
  collectedAt: row.collected_at || null,
  resolvedAt: row.resolved_at || null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const parseCoordinate = (value, min, max) => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    return null;
  }
  return num;
};

export const createReport = async (req, res, next) => {
  const uploadedFilePath = req.file?.path;
  const clientSubmissionId = typeof req.body?.clientSubmissionId === 'string' ? req.body.clientSubmissionId.trim() : '';

  try {
    if (clientSubmissionId && (clientSubmissionId.length < 8 || clientSubmissionId.length > 120)) {
      throw new AppError('Invalid report submission identifier.', 400, 'VALIDATION_ERROR');
    }
    const db = getDatabase();
    if (clientSubmissionId) {
      const existing = await selectOne(db, `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
        image_path, status, verification_status, rejection_reason, collected_at, resolved_at, created_at, updated_at
        FROM waste_reports WHERE citizen_id=? AND client_submission_id=?`, [req.user.id, clientSubmissionId]);
      if (existing) {
        removeUploadedFileQuietly(uploadedFilePath);
        return res.status(200).json({ message: 'This report submission was already received.', report: toReportResponse(existing), duplicate: true });
      }
    }
    const issueCategory = typeof req.body?.issueCategory === 'string' ? req.body.issueCategory.trim() : null;
    if (issueCategory && !isIssueCategory(issueCategory)) throw new AppError('Please select a valid issue category.', 400, 'VALIDATION_ERROR');
    const category = issueCategory
      ? ISSUE_CATEGORY_CONFIG[issueCategory].wasteCategory
      : typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const latitude = parseCoordinate(req.body?.latitude, -90, 90);
    const longitude = parseCoordinate(req.body?.longitude, -180, 180);
    const district = typeof req.body?.district === 'string' ? req.body.district.trim().slice(0, 100) : '';
    const ward = typeof req.body?.ward === 'string' ? req.body.ward.trim().slice(0, 100) : '';
    const severityValues = ['unassessed','low','moderate','high','severe'];
    if (req.body?.reportedSeverity !== undefined && !severityValues.includes(req.body.reportedSeverity)) {
      throw new AppError('Please select a valid reported severity.', 400, 'VALIDATION_ERROR');
    }
    const reportedSeverity = req.body?.reportedSeverity || 'unassessed';
    const estimatedWeightKg=req.body?.estimatedWeightKg===undefined||String(req.body.estimatedWeightKg).trim()===''?null:Number(req.body.estimatedWeightKg);
    if(estimatedWeightKg!==null&&(!Number.isFinite(estimatedWeightKg)||estimatedWeightKg<0||estimatedWeightKg>100000))throw new AppError('Estimated waste quantity must be between 0 and 100,000 kg.',400,'VALIDATION_ERROR');

    if (!ALLOWED_CATEGORIES.includes(category)) {
      throw new AppError('Please select a valid waste category.', 400, 'VALIDATION_ERROR');
    }

    if (description.length < 10) {
      throw new AppError(
        'Please provide a description of at least 10 characters.',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (description.length > 1000) {
      throw new AppError(
        'Description must be 1,000 characters or fewer.',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (latitude === null || longitude === null) {
      throw new AppError(
        'Please select a valid location on the map (latitude -90 to 90, longitude -180 to 180).',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (!req.file) {
      throw new AppError('Please upload a photograph of the waste issue.', 400, 'VALIDATION_ERROR');
    }

    const imagePath = env.isProduction ? req.file.path : `/uploads/reports/${req.file.filename}`;
    const imageSha256 = getFileSha256(req.file.buffer || req.file.path);
    const initialPriority = calculatePriority({
      category,
      createdAt: new Date().toISOString(),
      reportedSeverityLevel: reportedSeverity,
      nearSensitiveLocation: false,
      estimatedWeightKg,
      issueCategoryPriority: issueCategory?ISSUE_CATEGORY_CONFIG[issueCategory].priority:null,
    });

    const created = await withTransaction(db, async () => {
      const result = await execute(db,
          `INSERT INTO waste_reports (
            citizen_id, reporter_id, category, title, description,
            latitude, longitude, district, ward, reported_severity, estimated_weight_kg, image_path, photo_url, image_sha256, issue_category, client_submission_id, status,
            priority_score, priority_level, priority_factors,
            severity_level, near_sensitive_location, verification_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, 'unassessed', 0, 'pending')`
        , [
          req.user.id,
          req.user.id,
          category,
          category,
          description,
          latitude,
          longitude,
          district || null,
          ward || null,
          reportedSeverity,
          estimatedWeightKg,
          imagePath,
          imagePath,
          imageSha256,
          issueCategory,
          clientSubmissionId || null,
          initialPriority.score,
          initialPriority.level,
          JSON.stringify(initialPriority.factors)
        ]);

      await execute(db,
        `INSERT INTO report_status_history (
          report_id, from_status, to_status, action, note, performed_by
        ) VALUES (?, NULL, 'submitted', 'submitted', 'Report submitted by citizen.', ?)`
      , [result.lastInsertRowid, req.user.id]);

      return selectOne(db,
          `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
                  image_path, status, verification_status, rejection_reason,
                  collected_at, resolved_at, created_at, updated_at
           FROM waste_reports
           WHERE id = ?`
        , [result.lastInsertRowid]);
    });
    await recordImageUpload({ reportId: created.id, sha256: imageSha256, imagePath, consented: req.body?.aiAnalysisConsent === 'true' });

    res.status(201).json({
      message: 'Waste report submitted successfully.',
      report: toReportResponse(created),
    });
  } catch (error) {
    if (clientSubmissionId) {
      try {
        const existing = await selectOne(getDatabase(), `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
          image_path, status, verification_status, rejection_reason, collected_at, resolved_at, created_at, updated_at
          FROM waste_reports WHERE citizen_id=? AND client_submission_id=?`, [req.user.id, clientSubmissionId]);
        if (existing) {
          removeUploadedFileQuietly(uploadedFilePath);
          return res.status(200).json({ message: 'This report submission was already received.', report: toReportResponse(existing), duplicate: true });
        }
      } catch { /* Preserve the original request error. */ }
    }
    removeUploadedFileQuietly(uploadedFilePath);
    next(error);
  }
};

export const getMyReports = async (req, res, next) => {
  try {
    const db = getDatabase();
    const rows = await selectAll(db,
        `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
                image_path, status, verification_status, rejection_reason,
                collected_at, resolved_at, created_at, updated_at
         FROM waste_reports
         WHERE citizen_id = ?
         ORDER BY created_at DESC, id DESC`
      , [req.user.id]);

    res.status(200).json({
      reports: rows.map(toReportResponse),
    });
  } catch (error) {
    next(error);
  }
};

export const getReportById = async (req, res, next) => {
  try {
    const reportId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
    }

    const db = getDatabase();
    const row = await selectOne(db,
        `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
                image_path, status, verification_status, rejection_reason,
                collected_at, resolved_at, created_at, updated_at
         FROM waste_reports
         WHERE id = ?`
      , [reportId]);

    if (!row) {
      throw new AppError('Report not found.', 404, 'NOT_FOUND');
    }

    const isOwner = row.citizen_id === req.user.id;
    const isStaff = req.user.role === 'admin' || req.user.role === 'collector';

    if (!isOwner && !isStaff) {
      throw new AppError('You do not have permission to view this report.', 403, 'FORBIDDEN');
    }

    res.status(200).json({
      report: {
        ...toReportResponse(row),
        statusHistory: await fetchPublicStatusHistory(db, reportId),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const disputeCollection = async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
    if (reason.length < 5) throw new AppError('Please explain why the collection is incorrect (at least 5 characters).', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    await withTransaction(db, async () => {
      const report = await selectOne(db, 'SELECT id,citizen_id,status FROM waste_reports WHERE id=?', [id]);
      if (!report) throw new AppError('Report not found.', 404, 'NOT_FOUND');
      if (report.citizen_id !== req.user.id) throw new AppError('You do not have permission to dispute this report.', 403, 'FORBIDDEN');
      if (!['collected','resolved'].includes(report.status)) throw new AppError('Only completed collection can be disputed.', 409, 'INVALID_TRANSITION');
      const now = new Date().toISOString();
      await execute(db, "UPDATE waste_reports SET status='under_review',resolved_at=NULL,resolved_by=NULL,resolution_notes=NULL,assigned_collector_id=NULL,collection_started_at=NULL,collection_exception_reason=?,updated_at=? WHERE id=?", [reason, now, id]);
      await execute(db, "UPDATE report_assignments SET is_active=0,ended_at=?,invalidated_at=?,invalidation_reason='Citizen disputed collection completion.' WHERE report_id=? AND is_active=1", [now, now, id]);
      await execute(db, "INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) VALUES(?,?,'under_review','collection_disputed',?,?)", [id, report.status, reason, req.user.id]);
    });
    const report = await selectOne(db, 'SELECT id,citizen_id,category,issue_category,description,latitude,longitude,reported_severity,is_demo,image_path,status,verification_status,rejection_reason,collected_at,resolved_at,created_at,updated_at FROM waste_reports WHERE id=?', [id]);
    res.status(200).json({ message: 'Collection dispute submitted for review.', report: { ...toReportResponse(report), statusHistory: await fetchPublicStatusHistory(db, id) } });
  } catch (error) { next(error); }
};
