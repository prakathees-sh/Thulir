import { getDatabase } from '../db/index.js';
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
  ['recollection_requested', 'Additional collection requested'],
  ['resolved', 'Report resolved'],
]);

const fetchPublicStatusHistory = (db, reportId) =>
  db
    .prepare(
      `SELECT id, to_status, action, created_at
       FROM report_status_history
       WHERE report_id = ?
       ORDER BY created_at ASC, id ASC`
    )
    .all(reportId)
    .filter((row) => PUBLIC_HISTORY_LABELS.has(row.action))
    .map((row) => ({
      id: row.id,
      status: row.to_status,
      action: row.action,
      label: PUBLIC_HISTORY_LABELS.get(row.action),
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

export const createReport = (req, res, next) => {
  const uploadedFilePath = req.file?.path;

  try {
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

    const imagePath = `/uploads/reports/${req.file.filename}`;
    const imageSha256 = getFileSha256(req.file.path);
    const db = getDatabase();
    const initialPriority = calculatePriority({
      category,
      createdAt: new Date().toISOString(),
      reportedSeverityLevel: reportedSeverity,
      nearSensitiveLocation: false,
      estimatedWeightKg,
      issueCategoryPriority: issueCategory?ISSUE_CATEGORY_CONFIG[issueCategory].priority:null,
    });

    const createTx = db.transaction(() => {
      const result = db
        .prepare(
          `INSERT INTO waste_reports (
            citizen_id, reporter_id, category, title, description,
            latitude, longitude, district, ward, reported_severity, estimated_weight_kg, image_path, photo_url, image_sha256, issue_category, status,
            priority_score, priority_level, priority_factors,
            severity_level, near_sensitive_location, verification_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, 'unassessed', 0, 'pending')`
        )
        .run(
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
          initialPriority.score,
          initialPriority.level,
          JSON.stringify(initialPriority.factors)
        );

      db.prepare(
        `INSERT INTO report_status_history (
          report_id, from_status, to_status, action, note, performed_by
        ) VALUES (?, NULL, 'submitted', 'submitted', 'Report submitted by citizen.', ?)`
      ).run(result.lastInsertRowid, req.user.id);

      return db
        .prepare(
          `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
                  image_path, status, verification_status, rejection_reason,
                  collected_at, resolved_at, created_at, updated_at
           FROM waste_reports
           WHERE id = ?`
        )
        .get(result.lastInsertRowid);
    });

    const created = createTx();
    recordImageUpload({ reportId: created.id, sha256: imageSha256, imagePath, consented: req.body?.aiAnalysisConsent === 'true' });

    res.status(201).json({
      message: 'Waste report submitted successfully.',
      report: toReportResponse(created),
    });
  } catch (error) {
    removeUploadedFileQuietly(uploadedFilePath);
    next(error);
  }
};

export const getMyReports = (req, res, next) => {
  try {
    const db = getDatabase();
    const rows = db
      .prepare(
        `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
                image_path, status, verification_status, rejection_reason,
                collected_at, resolved_at, created_at, updated_at
         FROM waste_reports
         WHERE citizen_id = ?
         ORDER BY created_at DESC, id DESC`
      )
      .all(req.user.id);

    res.status(200).json({
      reports: rows.map(toReportResponse),
    });
  } catch (error) {
    next(error);
  }
};

export const getReportById = (req, res, next) => {
  try {
    const reportId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
    }

    const db = getDatabase();
    const row = db
      .prepare(
        `SELECT id, citizen_id, category, issue_category, description, latitude, longitude, reported_severity, is_demo,
                image_path, status, verification_status, rejection_reason,
                collected_at, resolved_at, created_at, updated_at
         FROM waste_reports
         WHERE id = ?`
      )
      .get(reportId);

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
        statusHistory: fetchPublicStatusHistory(db, reportId),
      },
    });
  } catch (error) {
    next(error);
  }
};
