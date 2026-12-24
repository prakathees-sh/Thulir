import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('M5.1 site and assignment verification', () => {
  let tmpDir, server, base, db, closeDatabase, adminCookie, citizenCookie, firstCollectorCookie, secondCollectorCookie;
  let firstCollectorId, secondCollectorId;
  const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecotrack-m51-verify-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db');
    process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';
    const dbMod = await import('../src/db/index.js');
    closeDatabase = dbMod.closeDatabase;
    db = dbMod.initializeDatabase();
    const { hashPassword } = await import('../src/utils/auth.js');
    const password = hashPassword('VerifyPass123!');
    db.prepare('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)').run('Admin', 'admin@m51v.local', password, 'admin');
    firstCollectorId = Number(db.prepare('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)').run('First Collector', 'one@m51v.local', password, 'collector').lastInsertRowid);
    secondCollectorId = Number(db.prepare('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)').run('Second Collector', 'two@m51v.local', password, 'collector').lastInsertRowid);
    const { default: app } = await import('../src/app.js');
    server = app.listen(0, '127.0.0.1');
    const port = await new Promise((resolve, reject) => {
      server.once('listening', () => resolve(server.address().port));
      server.once('error', reject);
    });
    base = `http://127.0.0.1:${port}`;
    const login = async (email) => {
      const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'VerifyPass123!' }) });
      assert.equal(response.status, 200);
      return cookieOf(response);
    };
    adminCookie = await login('admin@m51v.local');
    firstCollectorCookie = await login('one@m51v.local');
    secondCollectorCookie = await login('two@m51v.local');
    const register = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName: 'Citizen', email: 'citizen@m51v.local', password: 'CitizenPass123!' }) });
    assert.equal(register.status, 201);
    citizenCookie = cookieOf(register);
    for (const id of [firstCollectorId, secondCollectorId]) {
      const response = await fetch(`${base}/api/admin/workers/${id}`, { method: 'PATCH', headers: { Cookie: adminCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ availabilityStatus: 'available', maxActiveTasks: 2, supportedCategories: ['Plastic Waste'], isActive: true }) });
      assert.equal(response.status, 200);
    }
  });

  after(() => {
    server?.close();
    closeDatabase?.();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const jsonRequest = (cookie, url, method = 'GET', body) => fetch(`${base}${url}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  it('keeps pending, rejected, inactive and non-operational sites out of public results', async () => {
    db.prepare(`INSERT INTO facilities(name,type,address,latitude,longitude,accepted_materials,status,is_active,verification_status,approval_status) VALUES ('Unapproved Directory Listing','recycling_center','42 Market Street',11.2,78.2,'["Plastic Waste"]','operational',1,'directory_listed','pending')`).run();
    db.prepare(`INSERT INTO facilities(name,type,address,latitude,longitude,accepted_materials,status,is_active,verification_status,approval_status) VALUES ('Closed Directory Listing','recycling_center','43 Market Street',11.3,78.3,'["Plastic Waste"]','closed',1,'directory_listed','approved')`).run();
    const directoryResponse = await jsonRequest(null, '/api/facilities');
    assert.deepEqual((await directoryResponse.json()).directoryListings, []);
    const created = await jsonRequest(adminCookie, '/api/admin/facilities', 'POST', {
      name: 'Pending Civic Site', type: 'drop_off_point', address: '12 River Road, Demo City', latitude: 11.1, longitude: 78.1,
      acceptedMaterials: ['Plastic Waste', 'Electronic Waste', 'Paper and Cardboard'], status: 'operational', publicDropoff: true,
      verificationStatus: 'verified', approvalStatus: 'pending',
    });
    assert.equal(created.status, 201);
    const site = (await created.json()).facility;
    assert.equal(site.approvalStatus, 'pending');
    assert.equal((await (await jsonRequest(null, '/api/facilities')).json()).facilities.length, 0);

    let response = await jsonRequest(adminCookie, `/api/admin/facilities/${site.id}`, 'PATCH', { approvalStatus: 'approved' });
    assert.equal(response.status, 200);
    let publicData = await (await jsonRequest(null, '/api/facilities')).json();
    assert.equal(publicData.facilities.length, 1);
    assert.deepEqual(publicData.facilities[0].acceptedMaterials, ['Plastic Waste', 'Electronic Waste', 'Paper and Cardboard']);
    assert.equal((await (await jsonRequest(null, '/api/facilities?material=Plastic%20Waste')).json()).facilities.length, 1);
    assert.equal((await (await jsonRequest(null, '/api/facilities?material=Organic%20Waste')).json()).facilities.length, 0);
    assert.equal((await (await jsonRequest(null, '/api/facilities?material=Paper%20and%20Cardboard')).json()).facilities.length, 1);

    response = await jsonRequest(adminCookie, `/api/admin/facilities/${site.id}`, 'PATCH', { approvalStatus: 'rejected' });
    assert.equal(response.status, 200);
    assert.equal((await (await jsonRequest(null, '/api/facilities')).json()).facilities.length, 0);
    response = await jsonRequest(adminCookie, `/api/admin/facilities/${site.id}`, 'PATCH', { approvalStatus: 'approved', isActive: false });
    assert.equal(response.status, 200);
    assert.equal((await (await jsonRequest(null, '/api/facilities')).json()).facilities.length, 0);
    response = await jsonRequest(adminCookie, `/api/admin/facilities/${site.id}`, 'PATCH', { isActive: true, status: 'maintenance' });
    assert.equal(response.status, 200);
    assert.equal((await (await jsonRequest(null, '/api/facilities')).json()).facilities.length, 0);
    const adminList = await (await jsonRequest(adminCookie, '/api/admin/facilities')).json();
    assert.equal(adminList.facilities.find((item) => item.id === site.id).status, 'maintenance');
  });

  it('invalidates the previous collector reference after reassignment', async () => {
    const form = new FormData();
    form.append('category', 'Plastic Waste');
    form.append('description', 'Waste beside the riverside community hall.');
    form.append('latitude', '11.1'); form.append('longitude', '78.1');
    form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'before.png');
    const submitted = await fetch(`${base}/api/reports`, { method: 'POST', headers: { Cookie: citizenCookie }, body: form });
    assert.equal(submitted.status, 201);
    const reportId = (await submitted.json()).report.id;
    assert.equal((await jsonRequest(adminCookie, `/api/admin/reports/${reportId}/review`, 'POST')).status, 200);
    assert.equal((await jsonRequest(adminCookie, `/api/admin/reports/${reportId}/verify`, 'POST', {})).status, 200);
    let response = await jsonRequest(adminCookie, `/api/admin/reports/${reportId}/assign`, 'POST', { collectorId: firstCollectorId });
    assert.equal(response.status, 200);
    const oldCode = (await response.json()).report.assignmentQr.code;
    response = await jsonRequest(adminCookie, `/api/admin/reports/${reportId}/assign`, 'POST', { collectorId: secondCollectorId, reason: 'Route coverage changed.' });
    assert.equal(response.status, 200);
    const newCode = (await response.json()).report.assignmentQr.code;
    assert.notEqual(oldCode, newCode);
    assert.equal((await jsonRequest(firstCollectorCookie, `/api/collector/tasks/${reportId}`)).status, 403);
    response = await jsonRequest(secondCollectorCookie, `/api/collector/tasks/${reportId}/verify-reference`, 'POST', { reference: oldCode });
    assert.equal(response.status, 400);
    response = await jsonRequest(secondCollectorCookie, `/api/collector/tasks/${reportId}/verify-reference`, 'POST', { reference: newCode });
    assert.equal(response.status, 200);
    const inactiveAssignment = db.prepare('SELECT invalidated_at FROM report_assignments WHERE report_id=? AND collector_id=?').get(reportId, firstCollectorId);
    assert.ok(inactiveAssignment.invalidated_at);
  });
});
