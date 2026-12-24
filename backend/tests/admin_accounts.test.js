import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('Admin Portal account access', () => {
  let tmpDir, server, base, closeDatabase, adminCookie, collectorCookie, citizenCookie;
  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
  const post = (route, body, cookie) => fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thulir-admin-test-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db'); process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads'); process.env.NODE_ENV = 'test';
    const dbMod = await import('../src/db/index.js'); closeDatabase = dbMod.closeDatabase; const db = dbMod.initializeDatabase();
    const { hashPassword } = await import('../src/utils/auth.js');
    db.prepare('INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)').run('Existing Admin','admin@test.local',hashPassword('AdminPassword123!'),'admin');
    db.prepare('INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)').run('Collector','collector@test.local',hashPassword('AdminPassword123!'),'collector');
    const { default: app } = await import('../src/app.js'); server = await new Promise((resolve) => { const s = app.listen(0,'127.0.0.1',()=>resolve(s)); }); base = `http://127.0.0.1:${server.address().port}`;
    adminCookie = cookieOf(await post('/api/auth/admin-login',{email:'admin@test.local',password:'AdminPassword123!'}));
    collectorCookie = cookieOf(await post('/api/auth/login',{email:'collector@test.local',password:'AdminPassword123!'}));
    citizenCookie = cookieOf(await post('/api/auth/register',{fullName:'Citizen',email:'citizen@test.local',password:'CitizenPassword123!'}));
  });
  after(() => { server?.close(); closeDatabase?.(); if (tmpDir) fs.rmSync(tmpDir,{recursive:true,force:true}); });

  it('restricts Admin Portal sign-in to administrators', async () => {
    const denied = await post('/api/auth/admin-login',{email:'collector@test.local',password:'AdminPassword123!'});
    assert.equal(denied.status,401);
    const citizenLogin = await post('/api/auth/login',{email:'citizen@test.local',password:'CitizenPassword123!'});
    assert.equal(citizenLogin.status,200);
    assert.equal((await (await fetch(`${base}/api/auth/me`,{headers:{Cookie:cookieOf(citizenLogin)}})).json()).user.role,'citizen');
  });
  it('keeps registration pending and grants no session or admin role', async () => {
    const response = await post('/api/auth/admin-requests',{fullName:'New Admin',email:'newadmin@test.local',password:'NewPassword123!',confirmPassword:'NewPassword123!'});
    assert.equal(response.status,201); assert.equal(cookieOf(response),'');
    const { getDatabase } = await import('../src/db/index.js'); const db = getDatabase();
    assert.equal(db.prepare('SELECT role FROM users WHERE email=?').get('newadmin@test.local'),undefined);
    assert.equal(db.prepare('SELECT status FROM admin_account_requests WHERE email=?').get('newadmin@test.local').status,'pending');
    const pendingLogin = await post('/api/auth/admin-login',{email:'newadmin@test.local',password:'NewPassword123!'}); assert.equal(pendingLogin.status,401);
  });
  it('allows only admins to approve or reject, then approved access works and rejected access does not', async () => {
    const denied = await fetch(`${base}/api/admin/accounts`,{headers:{Cookie:collectorCookie}}); assert.equal(denied.status,403);
    const citizenDenied = await fetch(`${base}/api/admin/accounts`,{headers:{Cookie:citizenCookie}}); assert.equal(citizenDenied.status,403);
    const list = await fetch(`${base}/api/admin/accounts`,{headers:{Cookie:adminCookie}}); assert.equal(list.status,200);
    const request = (await list.json()).requests.find((item)=>item.email==='newadmin@test.local');
    const approved = await post(`/api/admin/accounts/requests/${request.id}/decision`,{decision:'approve'},adminCookie); assert.equal(approved.status,200);
    const login = await post('/api/auth/admin-login',{email:'newadmin@test.local',password:'NewPassword123!'}); assert.equal(login.status,200);
    const current = await fetch(`${base}/api/auth/me`,{headers:{Cookie:cookieOf(login)}}); assert.equal((await current.json()).user.role,'admin');
    const logout = await fetch(`${base}/api/auth/logout`,{method:'POST',headers:{Cookie:cookieOf(login)}}); assert.equal(logout.status,200);
    const expiredSession = await fetch(`${base}/api/auth/me`,{headers:{Cookie:cookieOf(login)}}); assert.equal(expiredSession.status,401);
    const second = await post('/api/auth/admin-requests',{fullName:'Rejected Admin',email:'rejected@test.local',password:'NewPassword123!',confirmPassword:'NewPassword123!'});
    const requests = (await (await fetch(`${base}/api/admin/accounts`,{headers:{Cookie:adminCookie}})).json()).requests;
    const rejectedReq = requests.find((item)=>item.email==='rejected@test.local');
    const rejected = await post(`/api/admin/accounts/requests/${rejectedReq.id}/decision`,{decision:'reject'},adminCookie); assert.equal(rejected.status,200);
    assert.equal((await post('/api/auth/admin-login',{email:'rejected@test.local',password:'NewPassword123!'})).status,401);
    assert.equal(second.status,201);
  });
});
