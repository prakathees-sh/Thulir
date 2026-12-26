import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertWorkerEligible, getWorkerProfile, mapShift, validateShiftInput, checkShiftOverlap, parseTNDateTime, TN_TIME_ZONE } from '../utils/workforce.js';
import { generateAssignmentCode } from '../utils/qrCode.js';
import { ISSUE_CATEGORY_CONFIG } from '../utils/issueCategories.js';
import crypto from 'node:crypto';
import { hashPassword } from '../utils/auth.js';

const EMPLOYEE_ROLES = ['Team Leader','Sanitation Worker','Collection Worker','Volunteer','Recycling Specialist','Authorized Waste Specialist'];
const TEAM_AVAILABILITY = ['available','partially_assigned','busy','off_duty'];

const readArray = (value) => { try { const data = JSON.parse(value || '[]'); return Array.isArray(data) ? data : []; } catch { return []; } };

const mapTeam = async (db, row, report = null) => {
  const zones = (await selectAll(db, 'SELECT zone_name FROM team_coverage_zones WHERE team_id=? ORDER BY zone_name', [row.id])).map((item) => item.zone_name);
  const activeAssignments = Number((await selectOne(db, `SELECT COUNT(*) n FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id LEFT JOIN worker_profiles ap ON ap.user_id=a.collector_id
    WHERE (a.team_id=? OR (a.team_id IS NULL AND ap.team_id=?)) AND a.is_active=1 AND r.status IN ('assigned','in_progress','collected')`, [row.id,row.id])).n || 0);
  const overdueAssignments = Number((await selectOne(db, `SELECT COUNT(*) n FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id LEFT JOIN worker_profiles ap ON ap.user_id=a.collector_id
    WHERE (a.team_id=? OR (a.team_id IS NULL AND ap.team_id=?)) AND a.is_active=1 AND r.status IN ('assigned','in_progress') AND a.due_at IS NOT NULL AND a.due_at < ?`, [row.id,row.id,new Date().toISOString()])).n || 0);
  const completedAssignments = Number((await selectOne(db, `SELECT COUNT(*) n FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id
    WHERE a.team_id=? AND r.status IN ('collected','resolved')`, [row.id])).n || 0);
  const declinedAssignments = Number((await selectOne(db, "SELECT COUNT(*) n FROM report_assignments WHERE team_id=? AND acceptance_status='declined'", [row.id])).n || 0);
  const employeeCount = Number((await selectOne(db, 'SELECT COUNT(*) n FROM worker_profiles WHERE team_id=?', [row.id])).n || 0);
  const activeEmployeeCount = Number((await selectOne(db, "SELECT COUNT(*) n FROM worker_profiles p JOIN users u ON u.id=p.user_id WHERE p.team_id=? AND p.is_active=1 AND u.status='active'", [row.id])).n || 0);
  const employeeRows = await selectAll(db, "SELECT u.id,u.full_name,u.status user_status,p.worker_role,p.is_active FROM worker_profiles p JOIN users u ON u.id=p.user_id WHERE p.team_id=? ORDER BY CASE WHEN p.user_id=? THEN 0 ELSE 1 END,u.full_name", [row.id,row.leader_employee_id||-1]);
  const employees = await Promise.all(employeeRows.map(async (employee)=>{const profile=await getWorkerProfile(db,employee.id);return {id:employee.id,fullName:employee.full_name,workerRole:employee.worker_role||'Collection Worker',isActive:Boolean(employee.is_active)&&employee.user_status==='active',availability:profile?.availability||'off_duty',activeAssignments:profile?.activeAssignments||0,available:Boolean(profile?.eligible)};}));
  const leader = row.leader_employee_id ? await getWorkerProfile(db, row.leader_employee_id) : null;
  let availability = row.availability;
  if (row.is_active !== 1 || row.organization_active !== 1 || row.organization_availability === 'unavailable') availability = 'off_duty';
  else if (availability !== 'off_duty' && availability !== 'busy') availability = activeAssignments >= row.task_capacity ? 'busy' : activeAssignments ? 'partially_assigned' : 'available';
  let requiredSpecialization = report?.issue_category ? ISSUE_CATEGORY_CONFIG[report.issue_category]?.specialization : null;
  if (!requiredSpecialization && report?.category === 'Hazardous Waste') requiredSpecialization = 'authorized_hazardous';
  const reportZone = String(report?.ward || '').trim() || String(report?.district || '').trim();
  const zoneMatch = !report || zones.some((zone) => zone.toLowerCase() === reportZone.toLowerCase()) || (reportZone.toLowerCase() !== 'karur' && zones.some((zone) => zone.toLowerCase() === 'karur'));
  const orgTypeRequirement=ISSUE_CATEGORY_CONFIG[report?.issue_category];const allowedOrgTypes=orgTypeRequirement?.organizationTypes|| (orgTypeRequirement?.organizationType?[orgTypeRequirement.organizationType]:[]);
  const orgTypeMatch = !report || !allowedOrgTypes.length || allowedOrgTypes.includes(row.organization_type);
  const specializationMatch = !requiredSpecialization || row.specialization === requiredSpecialization;
  const leaderSafe = !report || report.category !== 'Hazardous Waste' && report.issue_category !== 'hazardous_waste' || (row.specialization === 'authorized_hazardous' && row.organization_type === 'municipality' && employees.some((employee)=>employee.workerRole==='Authorized Waste Specialist'&&employee.available));
  const available = row.is_active === 1 && row.organization_active === 1 && row.organization_availability !== 'unavailable' && availability !== 'off_duty' && availability !== 'busy' && activeAssignments < row.task_capacity && employees.some((employee)=>employee.available);
  const eligible = available && orgTypeMatch && specializationMatch && leaderSafe;
  return {
    id: row.id, name: row.name, organizationId: row.organization_id, organizationName: row.organization_name,
    organizationType: row.organization_type, organizationActive: Boolean(row.organization_active), leaderEmployeeId: row.leader_employee_id,
    leaderName: leader?.fullName || null, leader, primaryZone: row.primary_zone, zones,
    specialization: row.specialization, availability, baseAvailability: row.availability,
    employees, employeeCount, activeEmployeeCount, availableEmployeeCount:employees.filter((employee)=>employee.available).length, taskCapacity: Number(row.task_capacity), activeAssignments, overdueAssignments, completedAssignments,
    declinedAssignments, remainingCapacity: Math.max(0, Number(row.task_capacity) - activeAssignments),
    isActive: Boolean(row.is_active), isDemo: Boolean(row.is_demo), eligible: Boolean(eligible),
    zoneMatch: Boolean(zoneMatch), requiresZoneConfirmation: Boolean(report && !zoneMatch),
    requiredSpecialization, recommendationReason: !orgTypeMatch ? 'Organization type does not match the suggested routing.' : !specializationMatch ? 'Team specialization does not match this issue.' : !leaderSafe ? 'Hazardous waste requires an authorized municipal specialist team.' : !available ? 'Team is off duty, inactive, or at capacity.' : zoneMatch ? `Recommended: ${row.name} covers ${reportZone || row.primary_zone}, has available capacity and matches the required specialization.` : `Neighboring-zone team: confirm coverage outside ${reportZone} before dispatch.`,
  };
};

const TEAM_SELECT = `SELECT t.*,o.name organization_name,o.type organization_type,o.is_active organization_active,o.availability organization_availability
  FROM workforce_teams t JOIN organizations o ON o.id=t.organization_id`;

const allTeams = async (db, report = null) => Promise.all((await selectAll(db, `${TEAM_SELECT} ORDER BY t.name`)).map((row) => mapTeam(db, row, report)));

export const getAdminTeams = async (req, res, next) => { try {
  const db = getDatabase(); const reportId = req.query.reportId ? Number(req.query.reportId) : null;
  const report = reportId ? await selectOne(db, 'SELECT id,category,issue_category,district,ward FROM waste_reports WHERE id=?', [reportId]) : null;
  if (reportId && !report) throw new AppError('Report not found.',404,'NOT_FOUND');
  let teams = await allTeams(db, report);
  const { organizationType, availability, zone, specialization, workload } = req.query;
  if (organizationType) teams = teams.filter((team) => team.organizationType === organizationType);
  if (availability) teams = teams.filter((team) => team.availability === availability);
  if (zone) teams = teams.filter((team) => team.zones.some((item) => item.toLowerCase() === String(zone).toLowerCase()));
  if (specialization) teams = teams.filter((team) => team.specialization === specialization);
  if (workload === 'available') teams = teams.filter((team) => team.remainingCapacity > 0);
  else if(workload==='at_capacity')teams=teams.filter((team)=>team.remainingCapacity===0);
  else if(workload==='idle')teams=teams.filter((team)=>team.activeAssignments===0);
  else if(workload==='active')teams=teams.filter((team)=>team.activeAssignments>0);
  if (report) teams.sort((a,b) => Number(b.eligible && b.zoneMatch)-Number(a.eligible && a.zoneMatch) || Number(b.eligible)-Number(a.eligible) || a.activeAssignments-b.activeAssignments);
  res.json({ teams, reportId: report?.id || null, issueRequirement: report ? ISSUE_CATEGORY_CONFIG[report.issue_category] || null : null });
} catch(e) { next(e); } };

export const createAdminTeam = async (req, res, next) => { try {
  const db = getDatabase(); const body = req.body || {}; const name = String(body.name || '').trim();
  const organizationId = Number(body.organizationId); const primaryZone = String(body.primaryZone || '').trim();
  const specialization = String(body.specialization || '').trim(); const capacity = Number(body.taskCapacity || 3);
  const organization = await selectOne(db, 'SELECT id FROM organizations WHERE id=? AND is_active=1', [organizationId]);
  if (name.length < 3 || !organization || !primaryZone || !specialization || !Number.isInteger(capacity) || capacity < 1 || capacity > 100) throw new AppError('Provide a team name, active organization, zone, specialization and valid capacity.',400,'VALIDATION_ERROR');
  if (body.availability && !TEAM_AVAILABILITY.includes(body.availability)) throw new AppError('Invalid team availability.',400,'VALIDATION_ERROR');
  const zones = [...new Set([primaryZone,...(Array.isArray(body.zones)?body.zones.map(String):[])].map((zone)=>zone.trim()).filter(Boolean))];
  const result = await withTransaction(db, async () => {
    const created = await execute(db, `INSERT INTO workforce_teams(name,organization_id,primary_zone,specialization,availability,task_capacity,is_active,is_demo)
      VALUES(?,?,?,?,?,?,?,?)`, [name,organizationId,primaryZone,specialization,body.availability || 'available',capacity,body.isActive === false ? 0 : 1,body.isDemo ? 1 : 0]);
    for (const zone of zones) await execute(db, 'INSERT INTO team_coverage_zones(team_id,zone_name) VALUES(?,?)', [created.lastInsertRowid,zone]);
    return created.lastInsertRowid;
  });
  res.status(201).json({ team: (await allTeams(db)).find((team) => team.id === result) });
} catch(e) { next(e); } };

export const updateAdminTeam = async (req, res, next) => { try {
  const db = getDatabase(); const id = Number(req.params.id); const current = await selectOne(db, 'SELECT * FROM workforce_teams WHERE id=?', [id]);
  if (!current) throw new AppError('Team not found.',404,'NOT_FOUND');
  const body = req.body || {}; const values = { name: String(body.name ?? current.name).trim(), organizationId: Number(body.organizationId ?? current.organization_id), leaderEmployeeId: body.leaderEmployeeId === undefined ? current.leader_employee_id : body.leaderEmployeeId ? Number(body.leaderEmployeeId) : null, primaryZone: String(body.primaryZone ?? current.primary_zone).trim(), specialization: String(body.specialization ?? current.specialization).trim(), availability: body.availability ?? current.availability, taskCapacity: Number(body.taskCapacity ?? current.task_capacity), isActive: body.isActive === undefined ? current.is_active : body.isActive ? 1 : 0, isDemo: body.isDemo === undefined ? current.is_demo : body.isDemo ? 1 : 0 };
  if (values.name.length < 3 || !await selectOne(db, 'SELECT id FROM organizations WHERE id=?', [values.organizationId]) || !values.primaryZone || !values.specialization || !TEAM_AVAILABILITY.includes(values.availability) || !Number.isInteger(values.taskCapacity) || values.taskCapacity < 1 || values.taskCapacity > 100) throw new AppError('Invalid team details.',400,'VALIDATION_ERROR');
  if (values.leaderEmployeeId && !await selectOne(db, 'SELECT user_id FROM worker_profiles WHERE user_id=? AND team_id=? AND is_active=1', [values.leaderEmployeeId,id])) throw new AppError('Team leader must be an active employee in this team.',400,'VALIDATION_ERROR');
  await withTransaction(db, async () => {
    await execute(db, `UPDATE workforce_teams SET name=?,organization_id=?,leader_employee_id=?,primary_zone=?,specialization=?,availability=?,task_capacity=?,is_active=?,is_demo=?,updated_at=? WHERE id=?`, [values.name,values.organizationId,values.leaderEmployeeId,values.primaryZone,values.specialization,values.availability,values.taskCapacity,values.isActive,values.isDemo,new Date().toISOString(),id]);
    if (Array.isArray(body.zones)) { await execute(db, 'DELETE FROM team_coverage_zones WHERE team_id=?', [id]); for (const zone of [...new Set([values.primaryZone,...body.zones.map(String).map((z)=>z.trim()).filter(Boolean)])]) await execute(db, 'INSERT INTO team_coverage_zones(team_id,zone_name) VALUES(?,?)', [id,zone]); }
  });
  res.json({ team: (await allTeams(db)).find((team) => team.id === id) });
} catch(e) { next(e); } };

export const createAdminWorker = async (req,res,next) => { try {
  const db=getDatabase(); const body=req.body||{}; const fullName=String(body.fullName||'').trim(); const email=String(body.email||'').trim().toLowerCase(); const teamId=body.teamId?Number(body.teamId):null;
  if(fullName.length<3||!/^\S+@\S+\.\S+$/.test(email)||!EMPLOYEE_ROLES.includes(body.workerRole)) throw new AppError('Provide a valid employee name, email and role.',400,'VALIDATION_ERROR');
  const employeeAvailability=body.availabilityStatus||body.availability||'available';const employeeCapacity=body.maxActiveTasks===undefined?3:Number(body.maxActiveTasks);
  if(!['available','on_duty','busy','off_duty','on_leave'].includes(employeeAvailability)||!Number.isInteger(employeeCapacity)||employeeCapacity<1||employeeCapacity>50)throw new AppError('Invalid employee availability or task capacity.',400,'VALIDATION_ERROR');
  const team=teamId?await selectOne(db,'SELECT * FROM workforce_teams WHERE id=? AND is_active=1',[teamId]):null; if(teamId&&!team) throw new AppError('Team is not available.',400,'VALIDATION_ERROR');
  const asArray=(value)=>Array.isArray(value)?value.map(String):typeof value==='string'?value.split(',').map((item)=>item.trim()).filter(Boolean):[];
  const created=await withTransaction(db,async()=>{const user=await execute(db,`INSERT INTO users(full_name,email,password_hash,role,status,organization_id) VALUES(?,?,?,'collector','active',?)`,[fullName,email,hashPassword(crypto.randomBytes(24).toString('hex')),team?.organization_id||null]);const id=Number(user.lastInsertRowid);const code=String(body.employeeCode||`TH-${String(id).padStart(5,'0')}`).trim();await execute(db,`INSERT INTO worker_profiles(user_id,organization_id,district,wards,supported_categories,availability_status,max_active_tasks,is_active,is_demo,team_id,employee_code,worker_role,specialization) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,[id,team?.organization_id||null,String(body.zone||team?.primary_zone||'').trim(),JSON.stringify(asArray(body.wards)),JSON.stringify(asArray(body.supportedCategories)),employeeAvailability,employeeCapacity,body.isActive===false?0:1,body.isDemo?1:0,teamId,code,body.workerRole,String(body.specialization||team?.specialization||'general_collection')]);if(body.workerRole==='Team Leader'&&teamId)await execute(db,'UPDATE workforce_teams SET leader_employee_id=? WHERE id=?',[id,teamId]);return id;});
  res.status(201).json({worker:await getWorkerProfile(db,created)});
}catch(e){if(['SQLITE_CONSTRAINT_UNIQUE','23505'].includes(e.code))return next(new AppError('An employee with this email or employee ID already exists.',409,'DUPLICATE_EMPLOYEE'));next(e);} };

export const dispatchReportToTeam = async (req,res,next) => { try {
  const db=getDatabase(); const reportId=Number(req.params.id); const body=req.body||{}; const teamId=Number(body.teamId);
  const instructions=typeof body.instructions==='string'?body.instructions.trim():'';
  const reason=typeof body.reason==='string'?body.reason.trim():'';
  const dueAt=body.dueAt?parseTNDateTime(String(body.dueAt)):null;
  if(body.dueAt&&!dueAt) throw new AppError('Provide a valid due date.',400,'VALIDATION_ERROR');
  if(instructions.length>1500) throw new AppError('Dispatch instructions may be at most 1,500 characters.',400,'VALIDATION_ERROR');
  const result=await withTransaction(db,async()=>{
    const lockClause = db.kind === 'postgres' ? ' FOR UPDATE' : '';
    const current=await selectOne(db,`SELECT * FROM waste_reports WHERE id=?${lockClause}`,[reportId]);
    if(!current) throw new AppError('Report not found.',404,'NOT_FOUND');
    if(current.verification_status!=='verified'||!['under_review','assigned','in_progress','collected'].includes(current.status)) throw new AppError('Only verified reports awaiting, receiving or awaiting confirmation of collection can be dispatched.',409,'INVALID_TRANSITION');
    const previous=await selectOne(db,'SELECT * FROM report_assignments WHERE report_id=? AND is_active=1 ORDER BY id DESC LIMIT 1',[reportId]);
    const reassignment=Boolean(previous||current.assigned_collector_id);
    const assignmentDueAt=dueAt||previous?.due_at||null;
    if(reassignment&&reason.length<5) throw new AppError('Please provide a reassignment reason of at least 5 characters.',400,'VALIDATION_ERROR');
    const now=new Date().toISOString();
    if(previous) await execute(db,"UPDATE report_assignments SET is_active=0,ended_at=?,invalidated_at=?,invalidation_reason=? WHERE id=? AND is_active=1",[now,now,`Reassigned by administrator: ${reason}`,previous.id]);
    const teamRow=await selectOne(db,`${TEAM_SELECT} WHERE t.id=?${lockClause}`,[teamId]);
    if(!teamRow) throw new AppError('Team not found.',404,'NOT_FOUND');
    const team=await mapTeam(db,teamRow,current);
    if(!team.isActive||!team.organizationActive) throw new AppError('Team or organization is inactive.',409,'TEAM_INACTIVE');
    if(!team.eligible) throw new AppError(team.recommendationReason,409,'TEAM_INELIGIBLE');
    if(team.requiresZoneConfirmation&&!body.confirmOutsideZone) throw new AppError(`${team.recommendationReason} Confirm explicitly to continue.`,409,'ZONE_CONFIRMATION_REQUIRED');
    const collectorId=body.collectorId?Number(body.collectorId):(team.employees.find((employee)=>employee.id===team.leaderEmployeeId&&employee.available)?.id||team.employees.find((employee)=>employee.available)?.id);
    const worker=await getWorkerProfile(db,collectorId);
    if(!worker||!worker.isActive||!worker.eligible||!await selectOne(db,'SELECT user_id FROM worker_profiles WHERE user_id=? AND team_id=?',[collectorId,teamId])) throw new AppError('Select an available active employee in this team.',400,'INVALID_COLLECTOR');
    if(current.issue_category==='hazardous_waste'&&(team.specialization!=='authorized_hazardous'||team.organizationType!=='municipality'||worker.workerRole!=='Authorized Waste Specialist')) throw new AppError('Hazardous waste can only be dispatched to an authorized municipal specialist.',409,'SPECIALIST_REQUIRED');
    const active=Number((await selectOne(db,`SELECT COUNT(*) n FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id LEFT JOIN worker_profiles ap ON ap.user_id=a.collector_id WHERE (a.team_id=? OR (a.team_id IS NULL AND ap.team_id=?)) AND a.is_active=1 AND r.status IN ('assigned','in_progress','collected')`,[teamId,teamId])).n||0);
    if(active>=team.taskCapacity) throw new AppError('Team capacity has been reached.',409,'TEAM_AT_CAPACITY');
    const code=generateAssignmentCode(reportId);
    const assignment=await execute(db,`INSERT INTO report_assignments(report_id,collector_id,assigned_by,reason,verification_code,is_active,created_at,team_id,organization_id,dispatch_instructions,due_at,acceptance_status,dispatched_at) VALUES(?,?,?,?,?,1,?,?,?,?,?,'pending',?)`,[reportId,collectorId,req.user.id,reassignment?reason:instructions||null,code,now,teamId,team.organizationId,instructions||null,assignmentDueAt,now]);
    await execute(db,`UPDATE waste_reports SET assigned_collector_id=?,assigned_by=?,assigned_at=?,collection_started_at=NULL,proof_image_path=NULL,collection_notes=NULL,collected_at=NULL,collection_outcome='none',collection_exception_reason=NULL,recollection_reason=?,status='assigned',updated_at=? WHERE id=?`,[collectorId,req.user.id,now,reassignment?reason:null,now,reportId]);
    await execute(db,`INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) VALUES(?,?,?,?,?,?)`,[reportId,current.status,'assigned',reassignment?'reassigned':'team_dispatched',reassignment?`Reassigned to ${team.name} (${team.organizationName}). Reason: ${reason}`:`Dispatched to ${team.name} (${team.organizationName}) for pending acceptance.`,req.user.id]);
    return Number(assignment.lastInsertRowid);
  });
  res.status(201).json({message:'Dispatch sent for team acceptance.',assignmentId:result,teamId,acceptanceStatus:'pending'});
}catch(e){next(e);} };

export const getDispatchQueue = async (req,res,next) => { try {
  const db=getDatabase();const rows=await selectAll(db,`SELECT r.id,r.category,r.issue_category,r.district,r.ward,r.status,r.priority_score,r.priority_level,r.priority_override_score,r.priority_override_level,r.created_at,r.assigned_collector_id,a.id assignment_id,COALESCE(a.team_id,wp.team_id) team_id,a.acceptance_status,a.decline_reason,COALESCE(a.organization_id,wp.organization_id) organization_id,a.due_at,t.name team_name,o.name organization_name,o.type organization_type
    FROM waste_reports r LEFT JOIN report_assignments a ON a.id=(SELECT MAX(a2.id) FROM report_assignments a2 WHERE a2.report_id=r.id) LEFT JOIN worker_profiles wp ON wp.user_id=a.collector_id LEFT JOIN workforce_teams t ON t.id=COALESCE(a.team_id,wp.team_id) LEFT JOIN organizations o ON o.id=COALESCE(a.organization_id,wp.organization_id)
    WHERE r.status NOT IN ('resolved','rejected','cancelled') ORDER BY CASE COALESCE(r.priority_override_level,r.priority_level) WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,r.created_at ASC`);
  let queue=rows.map((row)=>({id:row.id,category:row.category,issueCategory:row.issue_category||null,zone:row.ward||row.district||'',status:row.status,priority:row.priority_override_level||row.priority_level,submittedAt:row.created_at,teamId:row.team_id||null,teamName:row.team_name||null,organizationName:row.organization_name||null,organizationType:row.organization_type||null,acceptanceStatus:row.acceptance_status||null,declineReason:row.decline_reason||null,dueAt:row.due_at||null,overdue:Boolean(row.due_at&&new Date(row.due_at)<new Date()&&['assigned','in_progress'].includes(row.status))}));
  const status=req.query.status; if(status==='unassigned') queue=queue.filter((row)=>!row.teamId);else if(status==='pending_acceptance')queue=queue.filter((row)=>row.acceptanceStatus==='pending');else if(status==='declined')queue=queue.filter((row)=>row.acceptanceStatus==='declined');else if(status==='in_progress')queue=queue.filter((row)=>['assigned','in_progress','collected'].includes(row.status));else if(status==='awaiting_verification')queue=queue.filter((row)=>row.status==='collected');else if(status==='overdue')queue=queue.filter((row)=>row.overdue);else if(status==='resolved'){const resolved=await selectAll(db,`SELECT r.id,r.category,r.issue_category,r.district,r.ward,r.status,r.priority_level,r.created_at,a.team_id,t.name team_name,o.name organization_name,o.type organization_type,a.acceptance_status FROM waste_reports r LEFT JOIN report_assignments a ON a.id=(SELECT MAX(id) FROM report_assignments WHERE report_id=r.id) LEFT JOIN workforce_teams t ON t.id=a.team_id LEFT JOIN organizations o ON o.id=a.organization_id WHERE r.status='resolved' ORDER BY r.created_at`);queue=resolved.map((row)=>({id:row.id,category:row.category,issueCategory:row.issue_category,zone:row.ward||row.district||'',status:row.status,priority:row.priority_level,submittedAt:row.created_at,teamId:row.team_id,teamName:row.team_name,organizationName:row.organization_name,organizationType:row.organization_type,acceptanceStatus:row.acceptance_status,dueAt:null,overdue:false}));}
  res.json({queue});
}catch(e){next(e);} };

export const getWorkforceSummary = async (req,res,next) => { try {
  const db=getDatabase();const teams=await allTeams(db);const employeeRow=await selectOne(db,"SELECT COUNT(*) n FROM worker_profiles");const workers=await listWorkers(db);const availableEmployees=workers.filter(w=>w.eligible).length;const dispatchCounts=await selectOne(db,`SELECT SUM(CASE WHEN a.acceptance_status='pending' AND a.is_active=1 AND r.status='assigned' THEN 1 ELSE 0 END) pending,SUM(CASE WHEN a.acceptance_status='declined' THEN 1 ELSE 0 END) declined,SUM(CASE WHEN a.is_active=1 AND a.acceptance_status='accepted' AND r.status IN ('assigned','in_progress','collected') THEN 1 ELSE 0 END) active FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id`);const completed=await selectOne(db,"SELECT COUNT(*) n FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id WHERE r.status IN ('collected','resolved')");const overdue=teams.reduce((total,team)=>total+team.overdueAssignments,0);const zones=await selectAll(db,`SELECT z.zone_name zone,COUNT(DISTINCT z.team_id) teams,COUNT(p.user_id) employees FROM team_coverage_zones z LEFT JOIN worker_profiles p ON p.team_id=z.team_id GROUP BY z.zone_name ORDER BY z.zone_name`);
  res.json({summary:{totalEmployees:Number(employeeRow.n),availableEmployees,totalTeams:teams.length,availableTeams:teams.filter(t=>t.eligible).length,busyTeams:teams.filter(t=>t.availability==='busy').length,pendingAcceptance:Number(dispatchCounts.pending||0),activeAssignments:Number(dispatchCounts.active||0),overdueAssignments:overdue,completedAssignments:Number(completed.n||0),declinedAssignments:Number(dispatchCounts.declined||0)},teams,zoneDistribution:zones});
}catch(e){next(e);} };

export const getTeamAssignmentHistory=async(req,res,next)=>{try{const teamId=Number(req.params.id);const db=getDatabase();if(!await selectOne(db,'SELECT id FROM workforce_teams WHERE id=?',[teamId]))throw new AppError('Team not found.',404,'NOT_FOUND');const rows=await selectAll(db,`SELECT a.id assignment_id,a.report_id,a.assigned_by,a.reason,a.is_active,a.ended_at,a.acceptance_status,a.created_at,a.accepted_at,a.declined_at,a.decline_reason,a.dispatch_instructions,u.full_name assigned_by_name,r.category,r.issue_category,r.status,r.priority_override_level,r.priority_level FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id LEFT JOIN worker_profiles ap ON ap.user_id=a.collector_id LEFT JOIN users u ON u.id=a.assigned_by WHERE a.team_id=? OR (a.team_id IS NULL AND ap.team_id=?) ORDER BY a.created_at DESC LIMIT 100`,[teamId,teamId]);const assignments=rows.map(row=>({assignmentId:row.assignment_id,reportId:row.report_id,issueCategory:row.issue_category,category:row.category,status:row.status,priority:row.priority_override_level||row.priority_level,acceptanceStatus:row.acceptance_status,dispatchedAt:row.created_at,assignedByName:row.assigned_by_name,reason:row.reason||null,isActive:Boolean(row.is_active),endedAt:row.ended_at||null,acceptedAt:row.accepted_at,declinedAt:row.declined_at,declineReason:row.decline_reason,instructions:row.dispatch_instructions}));res.json({assignments});}catch(e){next(e);}};

export const getTeamCoverageMap=async(req,res,next)=>{try{const rows=await selectAll(getDatabase(),`SELECT t.id team_id,t.name team_name,o.name organization_name,z.zone_name FROM workforce_teams t JOIN organizations o ON o.id=t.organization_id JOIN team_coverage_zones z ON z.team_id=t.id WHERE t.is_active=1 AND o.is_active=1 ORDER BY z.zone_name,t.name`);res.json({features:[],zones:rows.map(row=>({teamId:row.team_id,teamName:row.team_name,organizationName:row.organization_name,zone:row.zone_name}))});}catch(e){next(e);}};

const listWorkers = async (db) => Promise.all((await selectAll(db,"SELECT id FROM users WHERE role='collector' ORDER BY full_name")).map(({id})=>getWorkerProfile(db,id))).then((rows)=>rows.filter(Boolean));
const shiftQuery = `SELECT s.*,u.full_name worker_name,p.district FROM worker_shifts s JOIN users u ON u.id=s.worker_id LEFT JOIN worker_profiles p ON p.user_id=u.id`;

export const getAdminWorkforce = async (_req,res,next)=>{try{const db=getDatabase();const workers=await listWorkers(db);const now=new Date().toISOString();const shifts=(await selectAll(db,`${shiftQuery} WHERE s.status='scheduled' AND s.ends_at>? ORDER BY s.starts_at LIMIT 12`,[now])).map(mapShift);const completedShifts=(await selectAll(db,`${shiftQuery} WHERE s.status='completed' ORDER BY s.ends_at DESC LIMIT 10`)).map(mapShift);const reports=await selectOne(db,"SELECT COUNT(*) AS total,COUNT(CASE WHEN status='under_review' AND verification_status='verified' AND assigned_collector_id IS NULL THEN 1 END) AS unassigned FROM waste_reports WHERE status NOT IN ('resolved','rejected','cancelled')");res.json({timeZone:TN_TIME_ZONE,summary:{totalWorkers:workers.length,availableWorkers:workers.filter(w=>w.availability==='available'||w.availability==='on_duty').length,onDutyWorkers:workers.filter(w=>w.availability==='on_duty').length,atCapacityWorkers:workers.filter(w=>w.workloadBand==='at_capacity').length,unassignedTasks:Number(reports.unassigned||0),upcomingShifts:shifts.filter(s=>s.startsAt>now).length},workers,upcomingShifts:shifts,completedShifts});}catch(e){next(e);}};

export const getAdminWorkers = async (req,res,next)=>{try{const db=getDatabase();let workers=await listWorkers(db);const {organizationId,district,zone,teamId,role,specialization,availability,search=''}=req.query;if(organizationId)workers=workers.filter(w=>String(w.organizationId)===String(organizationId));if(district||zone)workers=workers.filter(w=>w.district.toLowerCase()===String(zone||district).toLowerCase());if(teamId)workers=workers.filter(w=>String(w.teamId)===String(teamId));if(role)workers=workers.filter(w=>w.workerRole===role);if(specialization)workers=workers.filter(w=>w.specialization===specialization);if(availability)workers=workers.filter(w=>w.availability===availability);const q=String(search).toLowerCase().trim();if(q)workers=workers.filter(w=>`${w.fullName} ${w.email} ${w.district} ${w.employeeCode}`.toLowerCase().includes(q));res.json({workers});}catch(e){next(e);}};

export const updateAdminWorker = async (req,res,next)=>{try{
  const db=getDatabase();const workerId=Number(req.params.id);const user=await selectOne(db,"SELECT id,organization_id FROM users WHERE id=? AND role='collector'",[workerId]);
  if(!user)throw new AppError('Employee not found.',404,'NOT_FOUND');
  const body=req.body||{};const current=await selectOne(db,'SELECT * FROM worker_profiles WHERE user_id=?',[workerId]);
  const updatedFullName=body.fullName===undefined?null:String(body.fullName).trim();if(updatedFullName!==null&&(updatedFullName.length<3||updatedFullName.length>120))throw new AppError('Employee name must be between 3 and 120 characters.',400,'VALIDATION_ERROR');
  const list=(value,previous)=>Array.isArray(value)?value.map(String):typeof value==='string'?value.split(',').map(x=>x.trim()).filter(Boolean):JSON.parse(previous||'[]');
  const teamId=body.teamId===undefined?(current?.team_id??null):(body.teamId?Number(body.teamId):null);
  const team=teamId?await selectOne(db,'SELECT id,organization_id,primary_zone,specialization FROM workforce_teams WHERE id=?',[teamId]):null;
  if(teamId&&!team)throw new AppError('Team not found.',400,'VALIDATION_ERROR');
  const orgId=body.organizationId===undefined?(team?.organization_id??current?.organization_id??user.organization_id??null):(body.organizationId===null?null:Number(body.organizationId));
  if(team&&orgId!==team.organization_id)throw new AppError('Employee and team must belong to the same organization.',409,'ORGANIZATION_MISMATCH');
  const district=body.zone!==undefined?String(body.zone).trim()||null:body.district!==undefined?String(body.district).trim()||null:team?.primary_zone||current?.district||null;
  const wards=JSON.stringify(body.wards===undefined?JSON.parse(current?.wards||'[]'):list(body.wards));const categories=JSON.stringify(body.supportedCategories===undefined?JSON.parse(current?.supported_categories||'[]'):list(body.supportedCategories));
  const availability=body.availabilityStatus??current?.availability_status??'available';const cap=body.maxActiveTasks===undefined?Number(current?.max_active_tasks||3):Number(body.maxActiveTasks);
  const workerRole=body.workerRole??current?.worker_role??'Collection Worker';const specialization=body.specialization??team?.specialization??current?.specialization??'general_collection';
  if(!['available','on_duty','busy','off_duty','on_leave'].includes(availability)||!Number.isInteger(cap)||cap<1||cap>50||!EMPLOYEE_ROLES.includes(workerRole))throw new AppError('Invalid employee role, availability or task capacity.',400,'VALIDATION_ERROR');
  const employeeCode=body.employeeCode===undefined?(current?.employee_code||`TH-${String(workerId).padStart(5,'0')}`):String(body.employeeCode).trim();const now=new Date().toISOString();
  await withTransaction(db,async()=>{if(updatedFullName!==null)await execute(db,'UPDATE users SET full_name=?,updated_at=? WHERE id=?',[updatedFullName,now,workerId]);await execute(db,`INSERT INTO worker_profiles(user_id,organization_id,district,wards,supported_categories,availability_status,max_active_tasks,is_active,is_demo,team_id,employee_code,worker_role,specialization,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET organization_id=excluded.organization_id,district=excluded.district,wards=excluded.wards,supported_categories=excluded.supported_categories,availability_status=excluded.availability_status,max_active_tasks=excluded.max_active_tasks,is_active=excluded.is_active,is_demo=excluded.is_demo,team_id=excluded.team_id,employee_code=excluded.employee_code,worker_role=excluded.worker_role,specialization=excluded.specialization,updated_at=excluded.updated_at`,[workerId,orgId,district,wards,categories,availability,cap,body.isActive===undefined?(current?.is_active??1):(body.isActive?1:0),body.isDemo===undefined?(current?.is_demo??0):(body.isDemo?1:0),teamId,employeeCode,workerRole,specialization,now]);if(current?.team_id&&(current.team_id!==teamId||workerRole!=='Team Leader'))await execute(db,'UPDATE workforce_teams SET leader_employee_id=NULL,updated_at=? WHERE id=? AND leader_employee_id=?',[now,current.team_id,workerId]);if(workerRole==='Team Leader'&&team)await execute(db,'UPDATE workforce_teams SET leader_employee_id=?,updated_at=? WHERE id=?',[workerId,now,teamId]);});
  res.json({worker:await getWorkerProfile(db,workerId)});
}catch(e){if(['SQLITE_CONSTRAINT_UNIQUE','23505'].includes(e.code))return next(new AppError('Employee code is already in use.',409,'DUPLICATE_EMPLOYEE'));next(e);}};

export const getAdminShifts=async(req,res,next)=>{try{const db=getDatabase();let query=`${shiftQuery} WHERE 1=1`;const args=[];if(req.query.workerId){query+=' AND s.worker_id=?';args.push(Number(req.query.workerId));}if(req.query.organizationId){query+=' AND s.organization_id=?';args.push(Number(req.query.organizationId));}if(req.query.from){query+=' AND s.ends_at>=?';args.push(req.query.from);}if(req.query.to){query+=' AND s.starts_at<=?';args.push(req.query.to);}query+=' ORDER BY s.starts_at';res.json({shifts:(await selectAll(db,query,args)).map(mapShift),timeZone:TN_TIME_ZONE});}catch(e){next(e);}};

export const createAdminShift=async(req,res,next)=>{try{const db=getDatabase();const data=validateShiftInput(req.body||{});const worker=await selectOne(db,"SELECT u.id,p.organization_id,p.is_active FROM users u LEFT JOIN worker_profiles p ON p.user_id=u.id WHERE u.id=? AND u.role='collector' AND u.status='active'",[data.workerId]);if(!worker||worker.is_active===0)throw new AppError('Select an active worker.',400,'INVALID_COLLECTOR');await checkShiftOverlap(db,data);const now=new Date().toISOString();const result=await execute(db,`INSERT INTO worker_shifts(worker_id,organization_id,kind,starts_at,ends_at,status,note,created_by,created_at,updated_at) VALUES(?,?,?,?,?, 'scheduled',?,?,?,?)`,[data.workerId,worker.organization_id??null,data.kind,data.startsAt,data.endsAt,data.note,req.user.id,now,now]);res.status(201).json({shift:mapShift(await selectOne(db,`${shiftQuery} WHERE s.id=?`,[result.lastInsertRowid]))});}catch(e){next(e);}};

export const updateAdminShift=async(req,res,next)=>{try{const db=getDatabase();const id=Number(req.params.id);const existing=await selectOne(db,'SELECT * FROM worker_shifts WHERE id=?',[id]);if(!existing)throw new AppError('Shift not found.',404,'NOT_FOUND');const data=validateShiftInput({...existing,workerId:req.body?.workerId??existing.worker_id,startsAt:req.body?.startsAt??existing.starts_at,endsAt:req.body?.endsAt??existing.ends_at,kind:req.body?.kind??existing.kind});const status=req.body?.status??existing.status;if(!['scheduled','completed','cancelled'].includes(status))throw new AppError('Invalid shift status.',400,'VALIDATION_ERROR');if(status==='completed'&&new Date(data.endsAt)>new Date())throw new AppError('A shift cannot be completed before it ends.',409,'INVALID_TRANSITION');const worker=await selectOne(db,"SELECT u.id,p.organization_id,u.organization_id user_organization_id,p.is_active FROM users u LEFT JOIN worker_profiles p ON p.user_id=u.id WHERE u.id=? AND u.role='collector' AND u.status='active'",[data.workerId]);if(!worker||status==='scheduled'&&worker.is_active===0)throw new AppError('Select an active worker for a scheduled shift.',400,'INVALID_COLLECTOR');await checkShiftOverlap(db,data,id);await execute(db,'UPDATE worker_shifts SET worker_id=?,organization_id=?,kind=?,starts_at=?,ends_at=?,status=?,note=?,updated_at=? WHERE id=?',[data.workerId,worker.organization_id??worker.user_organization_id??null,data.kind,data.startsAt,data.endsAt,status,req.body?.note??existing.note,new Date().toISOString(),id]);res.json({shift:mapShift(await selectOne(db,`${shiftQuery} WHERE s.id=?`,[id]))});}catch(e){next(e);}};

export const getCollectorSchedule=async(req,res,next)=>{try{const db=getDatabase();const worker=await getWorkerProfile(db,req.user.id);const now=new Date().toISOString();const shifts=(await selectAll(db,`${shiftQuery} WHERE s.worker_id=? AND s.status='scheduled' AND s.ends_at>=? ORDER BY s.starts_at LIMIT 20`,[req.user.id,now])).map(mapShift);const completed=(await selectAll(db,`${shiftQuery} WHERE s.worker_id=? AND s.status='completed' ORDER BY s.ends_at DESC LIMIT 10`,[req.user.id])).map(mapShift);const assignments=await selectAll(db,`SELECT r.id,r.status,r.recollection_reason,a.collected_at FROM report_assignments a JOIN waste_reports r ON r.id=a.report_id WHERE a.collector_id=? ORDER BY a.created_at DESC`,[req.user.id]);res.json({worker,upcomingShifts:shifts,completedShifts:completed,workload:{active:worker?.activeAssignments||0,completed:worker?.completedAssignments||0,recollections:worker?.recollectionTasks||0,completedToday:worker?.completedToday||0},recollectionTasks:assignments.filter(r=>r.recollection_reason&&r.status!=='resolved').map(r=>({reportId:r.id,status:r.status}))});}catch(e){next(e);}};

export const getEligibleWorkersForReport=async(db,report)=>(await listWorkers(db)).map(w=>({...w,eligible:w.eligible&&(!w.supportedCategories.length||w.supportedCategories.includes(report.category))&&(!w.district||!report.district||w.district.toLowerCase()===report.district.toLowerCase())&&(!w.wards.length||!report.ward||w.wards.some(x=>String(x).toLowerCase()===String(report.ward).toLowerCase()))}));
export { assertWorkerEligible };
