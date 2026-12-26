import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';

const mapDispatch = (row) => ({
  assignmentId: row.assignment_id, reportId: row.report_id, teamId: row.team_id,
  teamName: row.team_name, organizationId: row.organization_id, organizationName: row.organization_name,
  category: row.category, issueCategory: row.issue_category || null, description: row.description,
  latitude: row.latitude, longitude: row.longitude, district: row.district || '', ward: row.ward || '',
  imagePath: row.image_path, priority: row.priority_override_level || row.priority_level,
  priorityScore: row.priority_override_score ?? row.priority_score, reportStatus: row.report_status,
  instructions: row.dispatch_instructions || row.reason || '', dueAt: row.due_at || null,
  acceptanceStatus: row.acceptance_status, declinedAt: row.declined_at || null,
  declineReason: row.decline_reason || null, dispatchedAt: row.dispatched_at || row.created_at,
});

const DISPATCH_SELECT = `SELECT a.id assignment_id,a.report_id,a.team_id,a.organization_id,a.dispatch_instructions,a.reason,a.due_at,a.acceptance_status,a.declined_at,a.decline_reason,a.dispatched_at,a.created_at,
  t.name team_name,o.name organization_name,r.category,r.issue_category,r.description,r.latitude,r.longitude,r.district,r.ward,r.image_path,r.status report_status,r.priority_score,r.priority_level,r.priority_override_score,r.priority_override_level
  FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id LEFT JOIN workforce_teams t ON t.id=a.team_id LEFT JOIN organizations o ON o.id=a.organization_id`;

export const listOrganizationDispatches = async (req,res,next) => { try {
  const organizationId = req.user.organizationId;
  if (!organizationId) throw new AppError('Organization account is not linked to an organization.',403,'FORBIDDEN');
  const rows = await selectAll(getDatabase(), `${DISPATCH_SELECT} WHERE a.organization_id=? AND a.team_id IS NOT NULL AND a.is_active=1 ORDER BY CASE a.acceptance_status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END,a.created_at`, [organizationId]);
  res.json({ dispatches: rows.map(mapDispatch) });
} catch(e) { next(e); } };

const respond = async (req, res, next, scope) => { try {
  const db = getDatabase(); const assignmentId = Number(req.params.id); const status = req.body?.status;
  if (!['accepted','declined'].includes(status)) throw new AppError('Choose accept or decline.',400,'VALIDATION_ERROR');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0,1000) : '';
  if (status === 'declined' && reason.length < 5) throw new AppError('Provide a decline reason of at least 5 characters.',400,'VALIDATION_ERROR');
  const targetColumn = scope === 'collector' ? 'a.report_id' : 'a.id';
  const current = await selectOne(db, `SELECT a.*,r.status report_status,r.assigned_collector_id FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id WHERE ${targetColumn}=? AND a.is_active=1 ORDER BY a.id DESC LIMIT 1`, [assignmentId]);
  if (!current || !current.team_id || !current.is_active) throw new AppError('Active team dispatch not found.',404,'NOT_FOUND');
  if (scope === 'organization' && current.organization_id !== req.user.organizationId) throw new AppError('This dispatch belongs to another organization.',403,'FORBIDDEN');
  if (scope === 'collector' && current.collector_id !== req.user.id) throw new AppError('This dispatch belongs to another employee.',403,'FORBIDDEN');
  if (current.acceptance_status !== 'pending') throw new AppError('This dispatch has already been answered.',409,'INVALID_TRANSITION');
  const now = new Date().toISOString();
  await withTransaction(db, async () => {
    if (status === 'accepted') await execute(db, "UPDATE report_assignments SET acceptance_status='accepted',accepted_at=? WHERE id=? AND acceptance_status='pending'", [now,assignmentId]);
    else {
      await execute(db, "UPDATE report_assignments SET acceptance_status='declined',declined_at=?,decline_reason=?,is_active=0,ended_at=?,invalidated_at=?,invalidation_reason=? WHERE id=? AND acceptance_status='pending'", [now,reason,now,now,'Team declined dispatch.',assignmentId]);
      if (current.report_status === 'assigned' && current.assigned_collector_id === current.collector_id) await execute(db, "UPDATE waste_reports SET assigned_collector_id=NULL,status='under_review',updated_at=? WHERE id=?", [now,current.report_id]);
    }
    await execute(db, `INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) VALUES(?,?,?,?,?,?)`, [current.report_id,current.report_status,status === 'declined' ? 'under_review' : current.report_status,status === 'accepted' ? 'dispatch_accepted' : 'dispatch_declined',status === 'accepted' ? 'Team accepted the dispatch.' : `Team declined the dispatch: ${reason}`,req.user.id]);
  });
  res.json({ message: status === 'accepted' ? 'Dispatch accepted.' : 'Dispatch declined and returned to the dispatch queue.', acceptanceStatus: status });
} catch(e) { next(e); } };

export const respondToOrganizationDispatch = async (req,res,next) => respond(req,res,next,'organization');
export const respondToCollectorDispatch = async (req,res,next) => respond(req,res,next,'collector');
