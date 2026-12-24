import { closeDatabase, initializeDatabase } from './index.js';
import { hashPassword } from '../utils/auth.js';
import { generateAssignmentCode } from '../utils/qrCode.js';

// Fictional Karur workforce records for local demonstrations only.
const db = initializeDatabase();
const teamSpecs = [
  ['Municipal Sanitation Team A','municipality','Karur','municipal_sanitation',6,['Karur','Thanthonimalai'],'available'],
  ['Municipal Sanitation Team B','municipality','Kulithalai','municipal_sanitation',6,['Kulithalai','Krishnarayapuram'],'busy'],
  ['Municipal Specialized Waste Team','municipality','Aravakurichi','authorized_hazardous',6,['Aravakurichi','K.Paramathi','Pugalur'],'partially_assigned'],
  ['Green Karur Volunteers','ngo','Karur','public_cleanup',6,['Karur','Thanthonimalai','Manmangalam'],'available'],
  ['Eco Recovery Team','ngo','Pugalur','organic_collection',6,['Pugalur','Manmangalam','Kulithalai'],'available'],
];
const names = ['Kavin Raj','Meena Selvi','Arun Prakash','Divya Rani','Sathish Kumar','Nila Devi','Vignesh Anand','Kavitha M','Mohan Das','Pavithra S','Dinesh Babu','Revathi K','Surya Nathan','Janani P','Ramesh T','Priya V','Gokul S','Aarthi N','Bala Murugan','Yamuna R','Santhosh K','Keerthana M','Mani Vel','Nandhini S','Karthik R','Sowmiya D','Murali P','Tharani V','Hari Prasad','Thenmozhi A'];
const demoPassword = process.env.THULIR_DEMO_PASSWORD || 'ThulirDemo123!';
try {
  const admin = db.prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1").get();
  if (!admin) throw new Error('Run the existing staff seed first to create the demo admin.');
  const ensureOrg = (type) => {
    const name = type === 'municipality' ? 'Simulated Karur Municipal Service (Demo)' : 'Simulated Karur Environmental Network (Demo)';
    let row = db.prepare('SELECT id FROM organizations WHERE name=?').get(name);
    if (!row) {
      const result = db.prepare(`INSERT INTO organizations(name,type,address,latitude,longitude,district,service_districts,service_area_name,service_radius_km,availability,is_active,is_demo,verification_status)
        VALUES(?,?,?,10.9601,78.0766,'Karur','["Karur"]','Karur demonstration service area',25,'available',1,1,'demo')`)
        .run(name,type,`Fictional demonstration organization, Karur, Tamil Nadu`);
      row = { id: Number(result.lastInsertRowid) };
    }
    return row.id;
  };
  const orgs = { municipality: ensureOrg('municipality'), ngo: ensureOrg('ngo') };
  const addTeam = db.prepare(`INSERT INTO workforce_teams(name,organization_id,primary_zone,specialization,availability,task_capacity,is_active,is_demo)
    VALUES(?,?,?,?,?,?,1,1) ON CONFLICT DO NOTHING`);
  const addZone = db.prepare('INSERT OR IGNORE INTO team_coverage_zones(team_id,zone_name) VALUES(?,?)');
  const addEmployee = db.prepare(`INSERT INTO users(full_name,email,password_hash,role,status,organization_id) VALUES(?,?,?,'collector','active',?)
    ON CONFLICT(email) DO UPDATE SET full_name=excluded.full_name,role='collector',status='active',organization_id=excluded.organization_id`);
  const addProfile = db.prepare(`INSERT INTO worker_profiles(user_id,organization_id,district,wards,supported_categories,availability_status,max_active_tasks,is_active,is_demo,team_id,employee_code,worker_role,specialization)
    VALUES(?,?,?,'[]','[]',?,3,1,1,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET organization_id=excluded.organization_id,district=excluded.district,availability_status=excluded.availability_status,is_active=1,is_demo=1,team_id=excluded.team_id,employee_code=excluded.employee_code,worker_role=excluded.worker_role,specialization=excluded.specialization`);
  let employeeIndex = 0;
  db.transaction(() => {
    for (const [teamName,type,zone,specialization,count,zones,availability] of teamSpecs) {
      let team = db.prepare('SELECT id FROM workforce_teams WHERE name=? AND is_demo=1').get(teamName);
      if (!team) {
        const result = addTeam.run(teamName,orgs[type],zone,specialization,availability,type==='municipality'?4:3);
        team = { id: Number(result.lastInsertRowid) };
      } else db.prepare('UPDATE workforce_teams SET organization_id=?,primary_zone=?,specialization=?,availability=?,task_capacity=?,is_active=1 WHERE id=?').run(orgs[type],zone,specialization,availability,type==='municipality'?4:3,team.id);
      zones.forEach((item)=>addZone.run(team.id,item));
      let leaderId = null;
      for (let i=0;i<count;i+=1) {
        const index=employeeIndex++; const email=`demo.employee.${String(index+1).padStart(2,'0')}@thulir.demo.invalid`;
        addEmployee.run(names[index],email,hashPassword(demoPassword),orgs[type]);
        const employee=db.prepare('SELECT id FROM users WHERE email=?').get(email);
        const role=i===0?'Team Leader':specialization==='authorized_hazardous'&&i===1?'Authorized Waste Specialist':type==='ngo'&&specialization==='recycling'?'Recycling Specialist':type==='ngo'?'Volunteer':i%2?'Sanitation Worker':'Collection Worker';
        const employeeSpecialization=role==='Authorized Waste Specialist'?'authorized_hazardous':specialization;
        const employeeAvailability=availability==='off_duty'?'off_duty':(index%9===0?'busy':'available');
        addProfile.run(employee.id,orgs[type],zone,employeeAvailability,team.id,`TH-KAR-${String(index+1).padStart(3,'0')}`,role,employeeSpecialization);
        if (i===0) leaderId=employee.id;
      }
      db.prepare('UPDATE workforce_teams SET leader_employee_id=? WHERE id=?').run(leaderId,team.id);
    }
    let citizen=db.prepare("SELECT id FROM users WHERE email='citizen.demo@thulir.local'").get();
    if(!citizen){const created=db.prepare("INSERT INTO users(full_name,email,password_hash,role,status) VALUES('Thulir Simulated Citizen (Demo)','citizen.demo@thulir.local',?,'citizen','active')").run(hashPassword(demoPassword));citizen={id:Number(created.lastInsertRowid)};}
    const admin=db.prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1").get();
    const demos=[
      {key:'critical-hazard',issue:'hazardous_waste',category:'Hazardous Waste',priority:'critical',score:92,zone:'Karur',state:'pending',team:'Municipal Specialized Waste Team'},
      {key:'high-dumping',issue:'illegal_dumping',category:'Other',priority:'high',score:75,zone:'Thanthonimalai',state:'declined',team:'Municipal Sanitation Team A'},
      {key:'medium-recyclables',issue:'recyclable_accumulation',category:'Plastic Waste',priority:'medium',score:48,zone:'Karur',state:'accepted',team:'Green Karur Volunteers'},
      {key:'low-litter',issue:'public_littering',category:'Mixed Waste',priority:'low',score:18,zone:'Kulithalai',state:'unassigned'},
      {key:'organic-review',issue:'organic_accumulation',category:'Organic Waste',priority:'medium',score:54,zone:'Pugalur',state:'collected',team:'Eco Recovery Team'},
      {key:'overflowing-bin',issue:'overflowing_dustbin',category:'Mixed Waste',priority:'high',score:68,zone:'Manmangalam',state:'unassigned'},
    ];
    for(const [index,item] of demos.entries()){
      const title=`SIMULATED WORKFORCE DEMO ${item.key}`;let report=db.prepare('SELECT id FROM waste_reports WHERE title=?').get(title);if(!report){
        const now=new Date(Date.now()-(index+1)*3600000).toISOString();
        const team=item.team?db.prepare('SELECT id,leader_employee_id,organization_id FROM workforce_teams WHERE name=?').get(item.team):null;
        const status=item.state==='collected'?'collected':team&&item.state!=='declined'?'assigned':item.state==='declined'?'under_review':'submitted';
        const severity=item.priority==='critical'?'severe':item.priority==='high'?'high':'moderate';
        const inserted=db.prepare(`INSERT INTO waste_reports(citizen_id,reporter_id,category,title,description,district,ward,latitude,longitude,image_path,photo_url,reported_severity,priority_score,priority_level,severity_level,verification_status,status,assigned_collector_id,assigned_by,assigned_at,proof_image_path,collection_notes,collected_at,is_demo,issue_category,created_at,updated_at)
          VALUES(@citizenId,@reporterId,@category,@title,@description,'Karur',@ward,10.96,78.0766,'/uploads/reports/simulated-demo-placeholder.jpg','/uploads/reports/simulated-demo-placeholder.jpg',@severity,@score,@priority,@severity,'verified',@status,@collectorId,@adminId,@assignedAt,@proofPath,@notes,@collectedAt,1,@issueCategory,@createdAt,@updatedAt)`)
          .run({citizenId:citizen.id,reporterId:citizen.id,category:item.category,title,description:`SIMULATED DEMO: ${item.issue.replaceAll('_',' ')} report for workforce dispatch demonstration.`,ward:item.zone,severity,score:item.score,priority:item.priority,status,collectorId:status==='submitted'||status==='under_review'?null:team?.leader_employee_id||null,adminId:status==='submitted'?null:admin.id,assignedAt:team?now:null,proofPath:item.state==='collected'?'/uploads/reports/simulated-demo-placeholder.jpg':null,notes:item.state==='collected'?'SIMULATED DEMO: collection completed and awaiting admin verification.':null,collectedAt:item.state==='collected'?now:null,issueCategory:item.issue,createdAt:now,updatedAt:new Date().toISOString()});
        report={id:Number(inserted.lastInsertRowid)};
        db.prepare("INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) VALUES(?,NULL,'submitted','submitted','SIMULATED DEMO workforce report created.',?)").run(report.id,admin.id);
        if(team){const accepted=item.state==='declined'?'declined':item.state==='pending'?'pending':'accepted';const active=accepted==='declined'?0:1;const ended=active?null:now;db.prepare(`INSERT INTO report_assignments(report_id,collector_id,assigned_by,reason,verification_code,is_active,created_at,team_id,organization_id,dispatch_instructions,acceptance_status,accepted_at,declined_at,decline_reason,dispatched_at,collected_at,proof_image_path) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(report.id,team.leader_employee_id,admin.id,'SIMULATED DEMO workforce seed',generateAssignmentCode(report.id),active,now,team.id,team.organization_id,'SIMULATED DEMO dispatch instructions.',accepted,accepted==='accepted'?now:null,accepted==='declined'?now:null,accepted==='declined'?'SIMULATED DEMO: team capacity changed.':null,now,item.state==='collected'?now:null,item.state==='collected'?'/uploads/reports/simulated-demo-placeholder.jpg':null);db.prepare(`INSERT INTO report_status_history(report_id,from_status,to_status,action,note,performed_by) VALUES(?,? ,?,'team_dispatched',?,?)`).run(report.id,'submitted',status,`SIMULATED DEMO: dispatch state ${accepted}.`,admin.id);}
      }
    }
  })();
  console.log('Seeded 5 fictional Karur teams and 30 fictional employees. Each team has one leader and five members.');
} finally { closeDatabase(); }
