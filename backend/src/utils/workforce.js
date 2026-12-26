import { AppError } from '../middleware/errorHandler.js';
import { selectAll, selectOne } from '../db/query.js';

export const TN_TIME_ZONE = 'Asia/Kolkata';
export const WORKER_AVAILABILITY = ['available','on_duty','busy','off_duty','on_leave'];
export const WORKLOAD_THRESHOLDS=Object.freeze({moderate:Number(process.env.WORKLOAD_MODERATE_THRESHOLD)||0.4,nearCapacity:Number(process.env.WORKLOAD_NEAR_CAPACITY_THRESHOLD)||0.8});

export const parseTNDateTime = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  const input = value.trim();
  const hasZone = /(?:Z|[+-]\d\d:\d\d)$/i.test(input);
  const normalized = hasZone ? input : `${input.length === 16 ? `${input}:00` : input}+05:30`;
  const time = new Date(normalized);
  return Number.isFinite(time.getTime()) ? time.toISOString() : null;
};

const readArray = (value) => { try { const parsed=JSON.parse(value||'[]'); return Array.isArray(parsed)?parsed:[]; } catch { return []; } };
const ACTIVE_TASK_STATES = ['assigned','in_progress','collected'];

export const getWorkerLoad = async (db, workerId) => {
  const now = new Date();
  const rows=await selectAll(db,`SELECT r.status,r.recollection_reason,a.collected_at,a.collection_started_at FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id WHERE a.collector_id=? AND a.is_active=1`,[workerId]);
  const active=rows.filter((r)=>ACTIVE_TASK_STATES.includes(r.status));
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:TN_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const localDate=`${parts.find(p=>p.type==='year').value}-${parts.find(p=>p.type==='month').value}-${parts.find(p=>p.type==='day').value}`;
  const dayStart=new Date(`${localDate}T00:00:00+05:30`).toISOString();
  const dayEnd=new Date(new Date(dayStart).getTime()+86400000).toISOString();
  const completedToday=(await selectOne(db,`SELECT COUNT(*) AS n FROM report_assignments WHERE collector_id=? AND collected_at>=? AND collected_at<?`,[workerId,dayStart,dayEnd])).n;
  const completedAssignments=(await selectOne(db,`SELECT COUNT(*) AS n FROM report_assignments WHERE collector_id=? AND collected_at IS NOT NULL`,[workerId])).n;
  return { activeAssignments:active.length, pendingAssignments:active.filter((r)=>r.status==='assigned'&&!r.collection_started_at).length, completedAssignments:Number(completedAssignments||0), recollectionTasks:active.filter((r)=>Boolean(r.recollection_reason)).length, completedToday:Number(completedToday||0) };
};

export const getWorkerProfile = async (db, workerId, now = new Date()) => {
  const row=await selectOne(db,`SELECT u.id,u.full_name,u.email,u.status user_status,u.organization_id,o.name organization_name,p.* FROM users u LEFT JOIN worker_profiles p ON p.user_id=u.id LEFT JOIN organizations o ON o.id=p.organization_id WHERE u.id=? AND u.role='collector'`,[workerId]);
  if (!row) return null;
  const profile={ ...row, availability_status:row.availability_status||'available', max_active_tasks:Number(row.max_active_tasks||3), is_active:row.is_active===undefined?1:row.is_active };
  const load=await getWorkerLoad(db,workerId);
  const capacityUtilisation=Math.min(1,load.activeAssignments/profile.max_active_tasks);
  const nowIso=now.toISOString();
  const leave=await selectOne(db,`SELECT id FROM worker_shifts WHERE worker_id=? AND kind='leave' AND status='scheduled' AND starts_at<=? AND ends_at>? LIMIT 1`,[workerId,nowIso,nowIso]);
  const currentShift=await selectOne(db,`SELECT * FROM worker_shifts WHERE worker_id=? AND kind='shift' AND status='scheduled' AND starts_at<=? AND ends_at>? ORDER BY starts_at LIMIT 1`,[workerId,nowIso,nowIso]);
  let availability=profile.availability_status;
  if (leave) availability='on_leave';
  else if (profile.user_status!=='active'||!profile.is_active) availability='off_duty';
  else if (load.activeAssignments>=profile.max_active_tasks) availability='busy';
  else if (currentShift && !['off_duty','on_leave'].includes(availability)) availability='on_duty';
  const workloadBand=load.activeAssignments>=profile.max_active_tasks?'at_capacity':capacityUtilisation>=WORKLOAD_THRESHOLDS.nearCapacity?'near_capacity':capacityUtilisation>=WORKLOAD_THRESHOLDS.moderate?'moderate':'available';
  const supportedCategories=readArray(profile.supported_categories);
  const wards=readArray(profile.wards);
  const assignment=await selectOne(db,`SELECT r.id report_id,r.category,r.issue_category,r.status,a.acceptance_status,a.created_at FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id WHERE a.collector_id=? AND a.is_active=1 AND r.status IN ('assigned','in_progress','collected') ORDER BY a.created_at DESC LIMIT 1`,[workerId]);
  const workerTeam=profile.team_id?await selectOne(db,`SELECT t.is_active,t.availability,t.task_capacity,o.is_active organization_active,o.availability organization_availability,
    (SELECT COUNT(*) FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id LEFT JOIN worker_profiles ap ON ap.user_id=a.collector_id WHERE (a.team_id=t.id OR (a.team_id IS NULL AND ap.team_id=t.id)) AND a.is_active=1 AND r.status IN ('assigned','in_progress','collected')) active_count
    FROM workforce_teams t JOIN organizations o ON o.id=t.organization_id WHERE t.id=?`,[profile.team_id]):null;
  const teamEligible=!workerTeam||(workerTeam.is_active===1&&workerTeam.organization_active===1&&workerTeam.organization_availability!=='unavailable'&&!['off_duty','busy'].includes(workerTeam.availability)&&Number(workerTeam.active_count)<Number(workerTeam.task_capacity));
  const effectiveAvailability=workerTeam&&!teamEligible?(['busy'].includes(workerTeam.availability)||Number(workerTeam.active_count)>=Number(workerTeam.task_capacity)?'busy':'off_duty'):availability;
  return { id:row.id,fullName:row.full_name,email:row.email,organizationId:profile.organization_id??row.organization_id??null,organizationName:row.organization_name||'',district:profile.district||'',zone:profile.district||'',wards,supportedCategories,teamId:profile.team_id??null,employeeCode:profile.employee_code||'',workerRole:profile.worker_role||'Collection Worker',specialization:profile.specialization||'general_collection',baseAvailability:profile.availability_status,availability:effectiveAvailability,maxActiveTasks:profile.max_active_tasks,activeAssignments:load.activeAssignments,pendingAssignments:load.pendingAssignments,completedAssignments:load.completedAssignments,completedToday:load.completedToday,recollectionTasks:load.recollectionTasks,capacityUtilisation:Number(capacityUtilisation.toFixed(2)),workloadBand,isActive:Boolean(profile.is_active)&&row.user_status==='active',isDemo:Boolean(profile.is_demo),currentAssignment:assignment?{reportId:assignment.report_id,category:assignment.issue_category||assignment.category,status:assignment.status,acceptanceStatus:assignment.acceptance_status}:null,currentShift:currentShift?mapShift(currentShift):null,eligible:teamEligible&&row.user_status==='active'&&Boolean(profile.is_active)&&!leave&&!['off_duty','on_leave','busy'].includes(profile.availability_status)&&load.activeAssignments<profile.max_active_tasks };
};

export const mapShift = (row) => ({ id:row.id,workerId:row.worker_id,organizationId:row.organization_id,kind:row.kind,startsAt:row.starts_at,endsAt:row.ends_at,status:row.status,note:row.note||'',workerName:row.worker_name||'',district:row.district||'' });

export const validateShiftInput = (body) => {
  const startsAt=parseTNDateTime(body.startsAt); const endsAt=parseTNDateTime(body.endsAt);
  if (!startsAt||!endsAt||new Date(endsAt)<=new Date(startsAt)) throw new AppError('Shift end must be after its start; times use Asia/Kolkata when no offset is supplied.',400,'VALIDATION_ERROR');
  const kind=body.kind||'shift'; if(!['shift','leave'].includes(kind)) throw new AppError('Shift kind must be shift or leave.',400,'VALIDATION_ERROR');
  const workerId=Number(body.workerId); if(!Number.isInteger(workerId)||workerId<=0) throw new AppError('Select a valid worker.',400,'VALIDATION_ERROR');
  return { workerId,startsAt,endsAt,kind,note:typeof body.note==='string'?body.note.trim().slice(0,500):'' };
};

export const checkShiftOverlap = async (db, shift, excludeId = null) => {
  const exclusion = excludeId === null ? '' : ' AND id<>?';
  const params = [shift.workerId, shift.endsAt, shift.startsAt];
  if (excludeId !== null) params.push(excludeId);
  const conflict=await selectOne(db,`SELECT id,starts_at,ends_at FROM worker_shifts WHERE worker_id=? AND status='scheduled' AND starts_at<? AND ends_at>?${exclusion} LIMIT 1`,params);
  if(conflict) throw new AppError(`Shift conflicts with existing schedule #${conflict.id}.`,409,'SHIFT_OVERLAP');
};

export const assertWorkerEligible = async (db, workerId, report = null) => {
  const worker=await getWorkerProfile(db,workerId);
  if(!worker||!worker.isActive) throw new AppError('Selected worker is inactive or invalid.',400,'INVALID_COLLECTOR');
  if(!worker.eligible) throw new AppError(`Worker is not eligible for a new assignment (${worker.availability}, ${worker.activeAssignments}/${worker.maxActiveTasks}).`,409,'WORKER_UNAVAILABLE');
  if(report?.category&&worker.supportedCategories.length&&!worker.supportedCategories.includes(report.category)) throw new AppError('Worker does not support this waste category.',409,'WORKER_CATEGORY_MISMATCH');
  if(report?.district&&worker.district&&String(report.district).toLowerCase()!==worker.district.toLowerCase()) throw new AppError('Worker does not cover this district.',409,'WORKER_OUTSIDE_SERVICE_AREA');
  if(report?.ward&&worker.wards.length&&!worker.wards.some((w)=>String(w).toLowerCase()===String(report.ward).toLowerCase())) throw new AppError('Worker does not cover this ward.',409,'WORKER_OUTSIDE_SERVICE_AREA');
  return worker;
};
