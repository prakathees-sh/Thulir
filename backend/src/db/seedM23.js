import { closeDatabase, initializeDatabase } from './index.js';
import { hashPassword } from '../utils/auth.js';

const db = initializeDatabase();
const districts = [
  ['Karur', 10.9601, 78.0766], ['Tiruchirappalli', 10.7905, 78.7047],
  ['Coimbatore', 11.0168, 76.9558], ['Chennai', 13.0827, 80.2707],
  ['Erode', 11.3410, 77.7172], ['Namakkal', 11.2189, 78.1677],
  ['Salem', 11.6643, 78.1460], ['Madurai', 9.9252, 78.1198],
];
const demoPassword = process.env.THULIR_DEMO_PASSWORD || 'ThulirDemo123!';
const upsertUser = db.prepare(`INSERT INTO users(full_name,email,password_hash,role,status,organization_id)
  VALUES(?,?,? ,?,'active',?) ON CONFLICT(email) DO UPDATE SET full_name=excluded.full_name,
  role=excluded.role,status='active',organization_id=excluded.organization_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`);
const categoryList = JSON.stringify(['Plastic Waste','Organic Waste','Electronic Waste','Mixed Waste']);

const run = db.transaction(() => {
  const adminEmail = (process.env.STAFF_ADMIN_EMAIL || 'admin@ecotrack.local').trim().toLowerCase();
  let admin = db.prepare("SELECT id FROM users WHERE email=? AND role='admin'").get(adminEmail);
  if (!admin) {
    const result = upsertUser.run('Thulir Simulated Admin (Demo)', adminEmail, hashPassword(demoPassword), 'admin', null);
    admin = { id: result.lastInsertRowid };
  }
  let citizen = db.prepare("SELECT id FROM users WHERE email='citizen.demo@thulir.local'").get();
  if (!citizen) {
    const result = upsertUser.run('Thulir Simulated Citizen (Demo)', 'citizen.demo@thulir.local', hashPassword(demoPassword), 'citizen', null);
    citizen = { id: result.lastInsertRowid };
  }

  const workers = [];
  districts.forEach(([district], index) => {
    const organization = db.prepare("SELECT id FROM organizations WHERE district=? AND type='municipality' AND is_demo=1 ORDER BY id LIMIT 1").get(district);
    const email = `worker.${district.toLowerCase().replace(/[^a-z]+/g, '-')}.demo@thulir.local`;
    let user = db.prepare('SELECT id FROM users WHERE email=?').get(email);
    if (!user) {
      const result = upsertUser.run(`Simulated ${district} Worker (Demo)`, email, hashPassword(demoPassword), 'collector', organization?.id ?? null);
      user = { id: result.lastInsertRowid };
    }
    const availability = district === 'Namakkal' ? 'on_leave' : 'available';
    const capacity = district === 'Karur' ? 1 : 3;
    db.prepare(`INSERT INTO worker_profiles(user_id,organization_id,district,wards,supported_categories,availability_status,max_active_tasks,is_active,is_demo)
      VALUES(?,?,?,'["Demo Ward"]',?,?,?,1,1) ON CONFLICT(user_id) DO UPDATE SET organization_id=excluded.organization_id,district=excluded.district,
      wards=excluded.wards,supported_categories=excluded.supported_categories,availability_status=excluded.availability_status,
      max_active_tasks=excluded.max_active_tasks,is_active=1,is_demo=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
      .run(user.id, organization?.id ?? null, district, categoryList, availability, capacity);
    workers.push({ id: user.id, district, latitude: districts[index][1], longitude: districts[index][2] });

    const shiftDate = new Date('2030-01-05T09:00:00+05:30').toISOString();
    const shiftEnd = new Date('2030-01-05T17:00:00+05:30').toISOString();
    const exists = db.prepare("SELECT id FROM worker_shifts WHERE worker_id=? AND note='Simulated M2 demonstration shift' AND status='scheduled'").get(user.id);
    if (!exists) db.prepare(`INSERT INTO worker_shifts(worker_id,organization_id,kind,starts_at,ends_at,status,note,created_by)
      VALUES(?,?,'shift',?,?,'scheduled','Simulated M2 demonstration shift',?)`)
      .run(user.id, organization?.id ?? null, shiftDate, shiftEnd, admin.id);
  });

  const karurWorker = workers[0];
  const reports = [
    { key: 'karur-critical', district: 'Karur', lat: 10.9603, lng: 78.0768, category: 'Hazardous Waste', severity: 'severe', status: 'assigned', age: 96, text: 'SIMULATED DEMO: hazardous waste report used to demonstrate high priority and worker capacity.' },
    { key: 'karur-duplicate', district: 'Karur', lat: 10.9604, lng: 78.0769, category: 'Hazardous Waste', severity: 'high', status: 'submitted', age: 94, text: 'SIMULATED DEMO: nearby repeat hazardous waste report for duplicate suggestion.' },
    { key: 'karur-hotspot', district: 'Karur', lat: 10.9602, lng: 78.0770, category: 'Plastic Waste', severity: 'moderate', status: 'under_review', age: 48, text: 'SIMULATED DEMO: nearby unresolved report for hotspot demonstration.' },
    { key: 'karur-resolved', district: 'Karur', lat: 10.9601, lng: 78.0767, category: 'Plastic Waste', severity: 'low', status: 'resolved', age: 120, text: 'SIMULATED DEMO: resolved report excluded from active hotspot calculations.' },
    ...districts.slice(1).map(([district, lat, lng]) => ({ key: `regional-${district.toLowerCase()}`, district, lat, lng, category: 'Plastic Waste', severity: 'moderate', status: 'submitted', age: 12, text: `SIMULATED DEMO: regional workforce example for ${district}.` })),
  ];
  for (const item of reports) {
    const createdAt = new Date(Date.now() - item.age * 3600000).toISOString();
    let report = db.prepare('SELECT id FROM waste_reports WHERE title=?').get(`SIMULATED DEMO ${item.key}`);
    if (!report) {
      const result = db.prepare(`INSERT INTO waste_reports(citizen_id,reporter_id,category,title,description,district,latitude,longitude,image_path,photo_url,
        reported_severity,priority_score,priority_level,severity_level,verification_status,status,assigned_collector_id,assigned_by,assigned_at,resolved_at,is_demo,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'verified',?,?,?,?,?,1,?,?)`).run(citizen.id,citizen.id,item.category,`SIMULATED DEMO ${item.key}`,item.text,item.district,item.lat,item.lng,
        '/uploads/reports/simulated-demo-placeholder.jpg','/uploads/reports/simulated-demo-placeholder.jpg',item.severity,80,'critical',item.severity,
        item.status,item.status==='assigned'?karurWorker.id:null,item.status==='assigned'?admin.id:null,item.status==='assigned'?createdAt:null,item.status==='resolved'?createdAt:null,createdAt,new Date().toISOString());
      report = { id: result.lastInsertRowid };
    }
    if (item.status === 'assigned') {
      const assignment = db.prepare('SELECT id FROM report_assignments WHERE report_id=? AND collector_id=? AND is_active=1').get(report.id, karurWorker.id);
      if (!assignment) db.prepare(`INSERT INTO report_assignments(report_id,collector_id,assigned_by,reason,verification_code,is_active,created_at)
        VALUES(?,?,?,'Simulated demo capacity example',?,1,?)`).run(report.id,karurWorker.id,admin.id,`DEMO-${item.key.toUpperCase()}`,createdAt);
    }
  }
});

try {
  run();
  console.log(`Seeded simulated workers across eight Tamil Nadu districts, demo shifts and issue scenarios. Demo login password: ${demoPassword}`);
  console.log('All seeded reports, workers and schedules are explicitly marked SIMULATED DEMO; they are not real service records.');
} finally {
  closeDatabase();
}
