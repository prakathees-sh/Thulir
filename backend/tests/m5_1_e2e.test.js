import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('M5.1 Functional Completion — Drop-off Sites, Admin Access & E2E Flow', () => {
  let tmpDir;
  let server;
  let base;
  let closeDatabase;
  let adminCookie;
  let collectorCookie;
  let citizenCookie;
  let collectorId;

  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );

  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecotrack-m51-test-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db');
    process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';

    const dbMod = await import('../src/db/index.js');
    closeDatabase = dbMod.closeDatabase;
    const db = dbMod.initializeDatabase();

    const { hashPassword } = await import('../src/utils/auth.js');
    const pw = hashPassword('StaffPass123!');
    db.prepare('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
      'Admin User',
      'admin@m51.local',
      pw,
      'admin'
    );
    collectorId = db
      .prepare('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('Collector User', 'collector@m51.local', pw, 'collector').lastInsertRowid;

    const { default: app } = await import('../src/app.js');
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;

    const login = async (email) => {
      const res = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'StaffPass123!' }),
      });
      assert.equal(res.status, 200);
      return cookieOf(res);
    };

    adminCookie = await login('admin@m51.local');
    collectorCookie = await login('collector@m51.local');
  });

  after(() => {
    server?.close();
    closeDatabase?.();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('prevents citizen registration from granting admin privileges', async () => {
    const res = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Public User',
        email: 'citizen@m51.local',
        password: 'Password123!',
        role: 'admin',
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.user.role, 'citizen');
    citizenCookie = cookieOf(res);
  });

  it('supports admin organisation registry create, verification, activation and listing', async () => {
    const denied = await fetch(`${base}/api/admin/organizations`, {
      method: 'POST', headers: { Cookie: citizenCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name:'Untrusted Org', type:'ngo', latitude:11, longitude:78 }),
    });
    assert.equal(denied.status, 403);
    const created = await fetch(`${base}/api/admin/organizations`, {
      method: 'POST', headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name:'Simulated Karur NGO (Demo)', type:'ngo', latitude:10.96, longitude:78.07, district:'Karur', wards:['Ward 1'], serviceDistricts:['Karur'], supportedCategories:['Plastic Waste'], availability:'available', verificationStatus:'demo', isActive:true, isDemo:true }),
    });
    assert.equal(created.status, 201);
    const profile = (await created.json()).organization;
    assert.equal(profile.isDemo, true);
    assert.deepEqual(profile.serviceDistricts, ['Karur']);
    const updated = await fetch(`${base}/api/admin/organizations/${profile.id}`, {
      method: 'PATCH', headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ availability:'busy', verificationStatus:'verified', isDemo:false }),
    });
    assert.equal(updated.status, 200);
    const listed = await (await fetch(`${base}/api/admin/organizations`, { headers:{Cookie:adminCookie} })).json();
    assert.equal(listed.organizations.find((item)=>item.id===profile.id).verificationStatus, 'verified');
  });

  it('manages worker profiles and shifts with overlap checks and collector-only schedule access', async () => {
    assert.equal((await fetch(`${base}/api/admin/workforce`,{headers:{Cookie:collectorCookie}})).status,403);
    const profileRes=await fetch(`${base}/api/admin/workers/${collectorId}`,{method:'PATCH',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({district:'Karur',wards:['Ward 1'],supportedCategories:['Plastic Waste'],availabilityStatus:'available',maxActiveTasks:2,isActive:true})});
    assert.equal(profileRes.status,200);
    const created=await fetch(`${base}/api/admin/shifts`,{method:'POST',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({workerId:collectorId,startsAt:'2030-01-05T09:00',endsAt:'2030-01-05T17:00',kind:'shift'})});
    assert.equal(created.status,201);
    const overlap=await fetch(`${base}/api/admin/shifts`,{method:'POST',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({workerId:collectorId,startsAt:'2030-01-05T16:00',endsAt:'2030-01-05T20:00',kind:'shift'})});
    assert.equal(overlap.status,409);
    const schedule=await (await fetch(`${base}/api/collector/schedule`,{headers:{Cookie:collectorCookie}})).json();
    assert.equal(schedule.upcomingShifts.length,1);
    assert.equal(schedule.worker.district,'Karur');
  });

  it('supports public drop-off sites browsing/filtering and admin CRUD + deactivation', async () => {
    // Non-admins blocked from admin facility management
    assert.equal((await fetch(`${base}/api/admin/facilities`)).status, 401);
    assert.equal(
      (await fetch(`${base}/api/admin/facilities`, { headers: { Cookie: citizenCookie } })).status,
      403
    );

    // Admin creates a facility
    let res = await fetch(`${base}/api/admin/facilities`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'North Civic Drop-off',
        type: 'recycling_center',
        address: '100 Park Avenue, Demo City',
        latitude: 28.63,
        longitude: 77.21,
        acceptedMaterials: ['Plastic Waste', 'Electronic Waste'],
        openingHours: 'Mon–Sat, 9 AM – 5 PM',
        status: 'operational',
        publicDropoff: true,
        verificationStatus: 'verified',
      }),
    });
    assert.equal(res.status, 201);
    const createdSite = (await res.json()).facility;
    const siteId = createdSite.id;
    assert.equal(createdSite.approvalStatus, 'pending');
    res = await fetch(`${base}/api/facilities`);
    assert.equal((await res.json()).facilities.length, 0);
    res = await fetch(`${base}/api/admin/facilities/${siteId}`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalStatus: 'approved' }),
    });
    assert.equal(res.status, 200);

    // Citizen can browse and filter by accepted material
    res = await fetch(`${base}/api/facilities?material=${encodeURIComponent('Plastic Waste')}`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).facilities.length, 1);

    res = await fetch(`${base}/api/facilities?material=${encodeURIComponent('Organic Waste')}`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).facilities.length, 0);

    // Admin updates site
    res = await fetch(`${base}/api/admin/facilities/${siteId}`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ openingHours: 'Daily, 8 AM – 6 PM' }),
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).facility.openingHours, 'Daily, 8 AM – 6 PM');

    // Admin deactivates site -> hidden from public list, still visible to admin
    res = await fetch(`${base}/api/admin/facilities/${siteId}/deactivate`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).facility.status, 'closed');

    res = await fetch(`${base}/api/facilities`);
    assert.equal((await res.json()).facilities.length, 0);

    res = await fetch(`${base}/api/admin/facilities`, { headers: { Cookie: adminCookie } });
    assert.equal((await res.json()).facilities.length, 1);
  });

  it('completes the full end-to-end report lifecycle and updates analytics accurately', async () => {
    // 1. Citizen submits report
    const fd = new FormData();
    fd.append('category', 'Plastic Waste');
    fd.append('description', 'Overflowing plastic bin near civic center.');
    fd.append('latitude', '28.6139');
    fd.append('longitude', '77.209');
    fd.append('district', 'Karur');
    fd.append('ward', 'Ward 1');
    fd.append('image', new Blob([pngBytes], { type: 'image/png' }), 'before.png');
    let res = await fetch(`${base}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenCookie },
      body: fd,
    });
    assert.equal(res.status, 201);
    const reportId = (await res.json()).report.id;
    const overrideResponse=await fetch(`${base}/api/admin/reports/${reportId}/priority/override`,{method:'POST',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({overrideLevel:'high',overrideScore:63,reason:'Admin review prioritised this reported location.'})});
    assert.equal(overrideResponse.status,200);const overridden=(await overrideResponse.json()).report;assert.equal(overridden.priority.overrideScore,63);assert.equal(overridden.priority.overrideReason,'Admin review prioritised this reported location.');assert.ok(overridden.statusHistory.some(item=>item.action==='priority_overridden'));
    const recommendationResponse = await fetch(`${base}/api/admin/reports/${reportId}/recommendations`, { headers:{Cookie:adminCookie} });
    assert.equal(recommendationResponse.status, 200);
    const recommendations = await recommendationResponse.json();
    assert.ok(recommendations.organizations.ngos.some((org)=>org.name==='Simulated Karur NGO (Demo)' && org.wardMatch));
    const duplicateFd=new FormData();duplicateFd.append('category','Plastic Waste');duplicateFd.append('description','Another report at the same plastic waste location.');duplicateFd.append('latitude','28.6140');duplicateFd.append('longitude','77.2091');duplicateFd.append('district','Karur');duplicateFd.append('ward','Ward 1');duplicateFd.append('image',new Blob([pngBytes],{type:'image/png'}),'duplicate.png');
    const duplicateCreate=await fetch(`${base}/api/reports`,{method:'POST',headers:{Cookie:citizenCookie},body:duplicateFd});assert.equal(duplicateCreate.status,201);const duplicateId=(await duplicateCreate.json()).report.id;
    const suggestionRes=await fetch(`${base}/api/admin/reports/${reportId}/duplicates`,{headers:{Cookie:adminCookie}});const suggestions=(await suggestionRes.json()).suggestions;assert.ok(suggestions.some(x=>x.reportId===duplicateId));
    assert.equal((await fetch(`${base}/api/admin/reports/${reportId}/duplicates/${duplicateId}`,{method:'POST',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({action:'mark'})})).status,200);
    assert.equal((await fetch(`${base}/api/admin/reports/${reportId}/duplicates/${duplicateId}`,{method:'POST',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({action:'dismiss'})})).status,200);

    // 2. Admin reviews & accepts (verifies) report
    res = await fetch(`${base}/api/admin/reports/${reportId}/review`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
    });
    assert.equal(res.status, 200);

    res = await fetch(`${base}/api/admin/reports/${reportId}/verify`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ severityLevel: 'high', nearSensitiveLocation: true }),
    });
    assert.equal(res.status, 200);

    // 3. Admin assigns collector & receives QR reference
    res = await fetch(`${base}/api/admin/reports/${reportId}/assign`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ collectorId }),
    });
    assert.equal(res.status, 200);
    const qrCode = (await res.json()).report.assignmentQr.code;
    assert.ok(qrCode);
    await fetch(`${base}/api/admin/workers/${collectorId}`,{method:'PATCH',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({maxActiveTasks:1})});
    const capacityWorkers=await (await fetch(`${base}/api/admin/workers?availability=busy`,{headers:{Cookie:adminCookie}})).json();
    assert.equal(capacityWorkers.workers.find(w=>w.id===collectorId)?.eligible,false);
    await fetch(`${base}/api/admin/workers/${collectorId}`,{method:'PATCH',headers:{Cookie:adminCookie,'Content-Type':'application/json'},body:JSON.stringify({maxActiveTasks:2})});

    // 4. Collector verifies QR & starts collection
    res = await fetch(`${base}/api/collector/tasks/${reportId}/verify-reference`, {
      method: 'POST',
      headers: { Cookie: collectorCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: qrCode }),
    });
    assert.equal(res.status, 200);

    res = await fetch(`${base}/api/collector/tasks/${reportId}/start`, {
      method: 'POST',
      headers: { Cookie: collectorCookie },
    });
    assert.equal(res.status, 200);

    // 5. Collector submits proof
    const proofFd = new FormData();
    proofFd.append('proofImage', new Blob([pngBytes], { type: 'image/png' }), 'after.png');
    proofFd.append('notes', 'PRIVATE_FIELD_NOTE');
    res = await fetch(`${base}/api/collector/tasks/${reportId}/collect`, {
      method: 'POST',
      headers: { Cookie: collectorCookie },
      body: proofFd,
    });
    assert.equal(res.status, 200);

    // 6. Admin approves resolution
    res = await fetch(`${base}/api/admin/reports/${reportId}/resolve`, {
      method: 'POST',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Approved after photo review.' }),
    });
    assert.equal(res.status, 200);

    // 7. Citizen sees resolved status without private notes or QR reference
    res = await fetch(`${base}/api/reports/${reportId}`, {
      headers: { Cookie: citizenCookie },
    });
    assert.equal(res.status, 200);
    const citizenText = await res.text();
    const citizenReport = JSON.parse(citizenText).report;
    assert.equal(citizenReport.status, 'resolved');
    assert.ok(citizenReport.resolvedAt);
    assert.ok(!citizenText.includes('PRIVATE_FIELD_NOTE'));
    assert.ok(!citizenText.includes(qrCode));

    const dashboardRes = await fetch(`${base}/api/admin/dashboard`, { headers: { Cookie: adminCookie } });
    assert.equal(dashboardRes.status, 200);
    const dashboard = await dashboardRes.json();
    assert.equal(dashboard.summary.resolvedReports, 1);
    assert.equal(dashboard.summary.assignedReports, 0);

    // 8. M5 analytics reflects actual resolved report without exposing private data
    res = await fetch(`${base}/api/admin/analytics`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(res.status, 200);
    const analyticsText = await res.text();
    const analytics = JSON.parse(analyticsText);
    assert.equal(analytics.summary.totalReports, 2);
    assert.equal(analytics.summary.resolvedReports, 1);
    assert.equal(analytics.summary.resolutionRate, 50);
    assert.equal(analytics.issueIntelligence.potentialDuplicatePairs, 0);
    assert.ok(!analyticsText.includes('PRIVATE_FIELD_NOTE'));
    assert.ok(!analyticsText.includes(qrCode));
  });
});
