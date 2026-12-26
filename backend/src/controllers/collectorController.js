import { env } from '../config/env.js';
import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import { removeUploadedFileQuietly } from '../middleware/uploadMiddleware.js';
import { getEffectivePriority } from '../utils/priorityEngine.js';
import { getWorkerProfile, mapShift } from '../utils/workforce.js';
import { safeCompareCodes } from '../utils/qrCode.js';

const parseReportId = (raw) => {
  const reportId = Number.parseInt(raw, 10);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    throw new AppError('Invalid report ID.', 400, 'VALIDATION_ERROR');
  }
  return reportId;
};

const recordStatusHistory = (db, { reportId, fromStatus, toStatus, action, note, performedBy }) => execute(db,
    `INSERT INTO report_status_history (
      report_id, from_status, to_status, action, note, performed_by
    ) VALUES (?, ?, ?, ?, ?, ?)`
  , [reportId, fromStatus, toStatus, action, note || null, performedBy]);

const TASK_SELECT = `
  SELECT
    r.id,
    r.category,
    r.issue_category,
    r.description,
    r.address,
    r.latitude,
    r.longitude,
    r.image_path,
    r.status,
    r.verification_status,
    r.priority_score,
    r.priority_level,
    r.priority_factors,
    r.priority_override_score,
    r.priority_override_level,
    r.priority_override_reason,
    r.assigned_collector_id,
    r.assigned_at,
    r.collection_started_at,
    r.proof_image_path,
    r.collection_notes,
    r.collected_at,
    r.resolved_at,
    r.recollection_reason,
    r.collection_outcome,
    r.collection_exception_reason,
    r.created_at,
    r.updated_at,
    assigner.full_name AS assigned_by_name,
    a.id AS active_assignment_id,
    a.verified_by_collector_at AS assignment_verified_at,
    a.collection_started_at AS assignment_started_at,
    a.collected_at AS assignment_collected_at,
    a.proof_image_path AS assignment_proof_path,
    a.collection_notes AS assignment_notes,
    a.reason AS assignment_reason
    ,a.acceptance_status AS acceptance_status,
    a.team_id AS assignment_team_id,
    team.name AS team_name,
    organization.name AS organization_name,
    a.dispatch_instructions,
    a.due_at,
    a.decline_reason
  FROM waste_reports r
  LEFT JOIN users assigner ON assigner.id = r.assigned_by
  LEFT JOIN report_assignments a
    ON a.report_id = r.id AND a.collector_id = r.assigned_collector_id AND a.is_active = 1
  LEFT JOIN workforce_teams team ON team.id = a.team_id
  LEFT JOIN organizations organization ON organization.id = a.organization_id
`;

const mapTask = (row) => {
  const priority = getEffectivePriority(row);
  return {
    id: row.id,
    category: row.category,
    issueCategory: row.issue_category || null,
    description: row.description,
    address: row.address || null,
    instructions: row.assignment_reason || null,
    teamId: row.assignment_team_id || null,
    teamName: row.team_name || null,
    organizationName: row.organization_name || null,
    acceptanceStatus: row.acceptance_status || 'accepted',
    dueAt: row.due_at || null,
    declineReason: row.decline_reason || null,
    latitude: row.latitude,
    longitude: row.longitude,
    imagePath: row.image_path,
    status: row.status,
    verificationStatus: row.verification_status,
    priorityScore: priority.score,
    priorityLevel: priority.level,
    assignedAt: row.assigned_at,
    assignedByName: row.assigned_by_name || 'Admin',
    assignmentVerifiedAt: row.assignment_verified_at || null,
    collectionStartedAt: row.assignment_started_at || row.collection_started_at || null,
    collectedAt: row.assignment_collected_at || row.collected_at || null,
    proofImagePath: row.assignment_proof_path || row.proof_image_path || null,
    collectionNotes: row.assignment_notes || row.collection_notes || null,
    resolvedAt: row.resolved_at || null,
    recollectionReason: row.recollection_reason || null,
    collectionOutcome: row.collection_outcome || 'none',
    collectionExceptionReason: row.collection_exception_reason || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const requireOwnedTaskRow = async (db, reportId, collectorId) => {
  const row = await selectOne(db, `${TASK_SELECT} WHERE r.id = ?`, [reportId]);
  if (!row) {
    throw new AppError('Task not found.', 404, 'NOT_FOUND');
  }
  if (row.assigned_collector_id !== collectorId) {
    throw new AppError('You do not have permission to access this task.', 403, 'FORBIDDEN');
  }
  return row;
};

const fetchCollectorTaskDetail = async (db, reportId, collectorId) => {
  const row = await requireOwnedTaskRow(db, reportId, collectorId);
  const statusHistory = (await selectAll(db,
      `SELECT h.id, h.from_status, h.to_status, h.action, h.note, h.performed_by,
              u.full_name AS performed_by_name, h.created_at
       FROM report_status_history h JOIN users u ON u.id=h.performed_by
       WHERE h.report_id = ?
       ORDER BY h.created_at DESC, h.id DESC`
    , [reportId]))
    .map((h) => ({
      id: h.id,
      fromStatus: h.from_status,
      toStatus: h.to_status,
      action: h.action,
      note: h.note,
      performedBy: h.performed_by,
      performedByName: h.performed_by_name,
      createdAt: h.created_at,
    }));

  return {
    ...mapTask(row),
    statusHistory,
  };
};

export const getCollectorDashboard = async (req, res, next) => {
  try {
    const db = getDatabase();
    const rows = await selectAll(db, `${TASK_SELECT} WHERE r.assigned_collector_id = ? ORDER BY r.assigned_at DESC, r.id DESC`, [req.user.id]);

    const tasks = rows
      .map(mapTask)
      .sort((a, b) => b.priorityScore - a.priorityScore || b.id - a.id);

    const summary = {
      assignedTasks: tasks.filter((t) => t.status === 'assigned').length,
      activeCollections: tasks.filter(
        (t) => t.status === 'assigned' && Boolean(t.collectionStartedAt)
      ).length,
      awaitingAdminVerification: tasks.filter((t) => t.status === 'collected').length,
      completedCollections: tasks.filter(
        (t) => t.status === 'collected' || t.status === 'resolved'
      ).length,
      totalAssigned: tasks.length,
    };

    const recentAssignments = [...tasks]
      .sort((a, b) => (b.assignedAt || '').localeCompare(a.assignedAt || '') || b.id - a.id)
      .slice(0, 6);

    const worker=await getWorkerProfile(db,req.user.id);
    const upcomingShifts=(await selectAll(db,`SELECT s.*,u.full_name worker_name,p.district FROM worker_shifts s JOIN users u ON u.id=s.worker_id LEFT JOIN worker_profiles p ON p.user_id=u.id WHERE s.worker_id=? AND s.status='scheduled' AND s.ends_at>=? ORDER BY s.starts_at LIMIT 10`,[req.user.id,new Date().toISOString()])).map(mapShift);
    const completedShifts=(await selectAll(db,`SELECT s.*,u.full_name worker_name,p.district FROM worker_shifts s JOIN users u ON u.id=s.worker_id LEFT JOIN worker_profiles p ON p.user_id=u.id WHERE s.worker_id=? AND s.status='completed' ORDER BY s.ends_at DESC LIMIT 5`,[req.user.id])).map(mapShift);

    res.status(200).json({
      summary,
      worker,
      schedule:{upcoming:upcomingShifts,completed:completedShifts},
      tasks,
      recentAssignments,
    });
  } catch (error) {
    next(error);
  }
};

export const getCollectorAssignments = async (req, res, next) => {
  try {
    const db = getDatabase();
    const rows = await selectAll(db, `${TASK_SELECT} WHERE r.assigned_collector_id = ? ORDER BY r.assigned_at DESC, r.id DESC`, [req.user.id]);

    const assignments = rows
      .map(mapTask)
      .sort((a, b) => b.priorityScore - a.priorityScore || b.id - a.id);

    res.status(200).json({ assignments });
  } catch (error) {
    next(error);
  }
};

export const getCollectorTaskById = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const db = getDatabase();
    const task = await fetchCollectorTaskDetail(db, reportId, req.user.id);
    res.status(200).json({ task });
  } catch (error) {
    next(error);
  }
};

export const verifyAssignmentReference = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const reference =
      typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';

    if (!reference) {
      throw new AppError('Please enter or scan the assignment reference code.', 400, 'VALIDATION_ERROR');
    }

    const db = getDatabase();
    const row = await requireOwnedTaskRow(db, reportId, req.user.id);

    if (row.status !== 'assigned') {
      throw new AppError(
        `Cannot verify assignment reference when task status is "${row.status}".`,
        409,
        'INVALID_TRANSITION'
      );
    }

    if (row.acceptance_status === 'pending') throw new AppError('Accept the team dispatch before verifying its assignment reference.', 409, 'ACCEPTANCE_REQUIRED');

    const activeAssignment = await selectOne(db,
        `SELECT id, verification_code, verified_by_collector_at, expires_at, invalidated_at
         FROM report_assignments
         WHERE report_id = ? AND collector_id = ? AND is_active = 1
         ORDER BY id DESC
         LIMIT 1`
      , [reportId, req.user.id]);

    if (!activeAssignment || !activeAssignment.verification_code || activeAssignment.invalidated_at) {
      throw new AppError('No active assignment reference found for this task.', 404, 'NOT_FOUND');
    }

    if (activeAssignment.expires_at && new Date(activeAssignment.expires_at) <= new Date()) {
      await execute(db,`INSERT INTO assignment_verification_history(assignment_id,report_id,attempted_by,outcome,note) VALUES (?, ?, ?, 'expired', 'Assignment reference expired.')`,[activeAssignment.id, reportId, req.user.id]);
      throw new AppError('This assignment reference has expired.', 410, 'EXPIRED_REFERENCE');
    }

    if (!safeCompareCodes(reference, activeAssignment.verification_code)) {
      await execute(db,`INSERT INTO assignment_verification_history(assignment_id,report_id,attempted_by,outcome,note) VALUES (?, ?, ?, 'invalid_code', 'Reference did not match active assignment.')`,[activeAssignment.id, reportId, req.user.id]);
      throw new AppError(
        'Invalid or mismatched assignment reference code for this task.',
        400,
        'INVALID_REFERENCE'
      );
    }

    if (!activeAssignment.verified_by_collector_at) {
      const nowIso = new Date().toISOString();
      await withTransaction(db, async () => {
        await execute(db,
          `UPDATE report_assignments SET verified_by_collector_at = ? WHERE id = ?`
        , [nowIso, activeAssignment.id]);
        await execute(db,`INSERT INTO assignment_verification_history(assignment_id,report_id,attempted_by,outcome) VALUES (?, ?, ?, 'verified')`,[activeAssignment.id, reportId, req.user.id]);

        await recordStatusHistory(db, {
          reportId,
          fromStatus: 'assigned',
          toStatus: 'assigned',
          action: 'assignment_verified',
          note: 'Collector verified the assignment reference code.',
          performedBy: req.user.id,
        });
      });
    } else {
      await execute(db,`INSERT INTO assignment_verification_history(assignment_id,report_id,attempted_by,outcome) VALUES (?, ?, ?, 'already_verified')`,[activeAssignment.id, reportId, req.user.id]);
    }

    res.status(200).json({
      message: 'Assignment reference verified.',
      task: await fetchCollectorTaskDetail(db, reportId, req.user.id),
    });
  } catch (error) {
    next(error);
  }
};

export const startCollection = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const db = getDatabase();

    await withTransaction(db, async () => {
      const row = await requireOwnedTaskRow(db, reportId, req.user.id);

      if (row.status !== 'assigned') {
        throw new AppError(
          `Cannot start collection when task status is "${row.status}".`,
          409,
          'INVALID_TRANSITION'
        );
      }

      if (row.acceptance_status === 'pending') throw new AppError('Accept the team dispatch before starting collection.', 409, 'ACCEPTANCE_REQUIRED');

      if (!row.assignment_verified_at) {
        throw new AppError('Verify the assignment QR or reference before starting collection.', 409, 'ASSIGNMENT_VERIFICATION_REQUIRED');
      }

      if (row.assignment_started_at || row.collection_started_at) {
        throw new AppError('Collection has already been started for this task.', 409, 'ALREADY_STARTED');
      }

      const nowIso = new Date().toISOString();

      await execute(db,
        `UPDATE waste_reports SET collection_started_at = ?, updated_at = ? WHERE id = ?`
      , [nowIso, nowIso, reportId]);

      await execute(db,
        `UPDATE report_assignments
         SET collection_started_at = ?
         WHERE report_id = ? AND collector_id = ? AND is_active = 1`
      , [nowIso, reportId, req.user.id]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: 'assigned',
        toStatus: 'assigned',
        action: 'collection_started',
        note: 'Collector started collection.',
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: 'Collection started. Upload an after-collection photo when finished.',
      task: await fetchCollectorTaskDetail(db, reportId, req.user.id),
    });
  } catch (error) {
    next(error);
  }
};

export const submitCollectionProof = async (req, res, next) => {
  const uploadedFilePath = req.file?.path;

  try {
    const reportId = parseReportId(req.params.id);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const outcome = req.body?.outcome === 'partial' ? 'partial' : 'complete';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (notes.length > 1000) {
      throw new AppError('Collection notes must be 1,000 characters or fewer.', 400, 'VALIDATION_ERROR');
    }
    if (outcome === 'partial' && reason.length < 5) throw new AppError('Please explain why collection was only partial (at least 5 characters).', 400, 'VALIDATION_ERROR');

    const db = getDatabase();
    const row = await requireOwnedTaskRow(db, reportId, req.user.id);

    if (row.status !== 'assigned') {
      throw new AppError(
        `Cannot submit collection proof when task status is "${row.status}".`,
        409,
        'INVALID_TRANSITION'
      );
    }

    if (row.acceptance_status === 'pending') throw new AppError('Accept the team dispatch before submitting collection proof.', 409, 'ACCEPTANCE_REQUIRED');

    if (!row.assignment_started_at && !row.collection_started_at) {
      throw new AppError(
        'Please start collection before submitting collection proof.',
        409,
        'COLLECTION_NOT_STARTED'
      );
    }

    if (!req.file) {
      throw new AppError(
        'An after-collection photograph is required before marking this task Collected.',
        400,
        'PROOF_REQUIRED'
      );
    }

    const proofImagePath = env.isProduction ? req.file.path : `/uploads/proofs/${req.file.filename}`;
    const nowIso = new Date().toISOString();

    await withTransaction(db, async () => {
      await execute(db,
        `UPDATE waste_reports
         SET status = ?,
             proof_image_path = ?,
             collection_notes = ?,
             collected_at = ?,
             collection_outcome = ?,
             collection_exception_reason = ?,
             recollection_reason = NULL,
             updated_at = ?
         WHERE id = ?`
      , [outcome === 'partial' ? 'assigned' : 'collected', proofImagePath, notes || null, nowIso, outcome, outcome === 'partial' ? reason : null, nowIso, reportId]);

      await execute(db,
        `UPDATE report_assignments
         SET proof_image_path = ?,
             collection_notes = ?,
             collection_outcome = ?,
             collection_exception_reason = ?,
             collected_at = ?
         WHERE report_id = ? AND collector_id = ? AND is_active = 1`
      , [proofImagePath, notes || null, outcome, outcome === 'partial' ? reason : null, nowIso, reportId, req.user.id]);

      await recordStatusHistory(db, {
        reportId,
        fromStatus: 'assigned',
        toStatus: 'collected',
        action: outcome === 'partial' ? 'partially_collected' : 'collected',
        note: outcome === 'partial' ? `Partial collection. Reason: ${reason}${notes ? ` Notes: ${notes}` : ''}` : notes ? `Collection proof submitted. Notes: ${notes}` : 'Collection proof submitted. Awaiting admin verification.',
        performedBy: req.user.id,
      });
    });

    res.status(200).json({
      message: outcome === 'partial' ? 'Partial collection recorded. The task remains open for follow-up.' : 'Collection proof submitted. Report is now marked Collected and awaiting admin verification.',
      task: await fetchCollectorTaskDetail(db, reportId, req.user.id),
    });
  } catch (error) {
    removeUploadedFileQuietly(uploadedFilePath);
    next(error);
  }
};

export const reportCollectionBlocked = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 5) throw new AppError('Please explain why collection is blocked (at least 5 characters).', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    await withTransaction(db, async () => {
      const row = await requireOwnedTaskRow(db, reportId, req.user.id);
      if (row.status !== 'assigned' || row.acceptance_status === 'pending') throw new AppError('Only an accepted assigned task can be marked blocked.', 409, 'INVALID_TRANSITION');
      const now = new Date().toISOString();
      await execute(db,"UPDATE waste_reports SET collection_outcome='blocked',collection_exception_reason=?,updated_at=? WHERE id=?",[reason, now, reportId]);
      await recordStatusHistory(db, { reportId, fromStatus: row.status, toStatus: row.status, action: 'collection_blocked', note: reason, performedBy: req.user.id });
    });
    res.status(200).json({ message: 'Collection blockage recorded.', task: await fetchCollectorTaskDetail(db, reportId, req.user.id) });
  } catch (error) { next(error); }
};

export const reportCollectionDelay = async (req, res, next) => {
  try {
    const reportId = parseReportId(req.params.id);
    const kind = req.body?.kind;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!['delay', 'vehicle_unavailable'].includes(kind)) throw new AppError('Choose a delay or vehicle unavailability event.', 400, 'VALIDATION_ERROR');
    if (reason.length < 5) throw new AppError('Please provide a reason of at least 5 characters.', 400, 'VALIDATION_ERROR');
    const db = getDatabase();
    const row = await requireOwnedTaskRow(db, reportId, req.user.id);
    if (row.status !== 'assigned' || row.acceptance_status === 'pending') throw new AppError('Only an accepted active collection task can report a delay.', 409, 'INVALID_TRANSITION');
    const action = kind === 'vehicle_unavailable' ? 'vehicle_unavailable' : 'collection_delay_reported';
    await recordStatusHistory(db, { reportId, fromStatus: row.status, toStatus: row.status, action, note: reason, performedBy: req.user.id });
    res.status(200).json({ message: 'Operational issue recorded. The task remains active.', task: await fetchCollectorTaskDetail(db, reportId, req.user.id) });
  } catch (error) { next(error); }
};
