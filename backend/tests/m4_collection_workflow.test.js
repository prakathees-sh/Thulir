import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrateL1ReportLifecycle, migrateL6ReportSubmissionId } from '../src/db/migrations.js';
import { after, before, describe, it } from 'node:test';

describe('M4 collection workflow', () => {
  let tmpDir, server, base, closeDatabase, adminCookie, collectorCookie, citizenCookie, collectorId;
  const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecotrack-m4-test-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db');
    process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';
    const dbMod = await import('../src/db/index.js');
    closeDatabase = dbMod.closeDatabase;
    const db = dbMod.initializeDatabase();
    const { hashPassword } = await import('../src/utils/auth.js');
    const password = hashPassword('WorkflowPass123!');
    db.prepare('INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)').run('Admin', 'admin@m4.local', password, 'admin');
    collectorId = Number(db.prepare('INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)').run('Collector', 'collector@m4.local', password, 'collector').lastInsertRowid);
    const { default: app } = await import('../src/app.js');
    server = app.listen(0, '127.0.0.1');
    const port = await new Promise((resolve, reject) => {
      server.once('listening', () => resolve(server.address().port));
      server.once('error', reject);
    });
    base = `http://127.0.0.1:${port}`;
    const login = async (email) => {
      const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'WorkflowPass123!' }) });
      assert.equal(response.status, 200);
      return cookieOf(response);
    };
    adminCookie = await login('admin@m4.local');
    collectorCookie = await login('collector@m4.local');
    const register = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName: 'Citizen', email: 'citizen@m4.local', password: 'CitizenPass123!' }) });
    assert.equal(register.status, 201);
    citizenCookie = cookieOf(register);
  });

  after(() => {
    server?.close();
    closeDatabase?.();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('preserves legacy report rows when adding L1 lifecycle columns', () => {
    const legacyDb = new Database(':memory:');
    legacyDb.exec("CREATE TABLE waste_reports (id INTEGER PRIMARY KEY, status TEXT NOT NULL); INSERT INTO waste_reports VALUES (41, 'collected');");
    migrateL1ReportLifecycle(legacyDb);
    const row = legacyDb.prepare('SELECT id,status,collection_outcome,collection_exception_reason FROM waste_reports WHERE id=41').get();
    assert.deepEqual(row, { id: 41, status: 'collected', collection_outcome: 'complete', collection_exception_reason: null });
    legacyDb.close();
  });

  it('adds nullable, citizen-scoped submission ids without changing existing reports', () => {
    const legacyDb = new Database(':memory:');
    legacyDb.exec('CREATE TABLE waste_reports (id INTEGER PRIMARY KEY, citizen_id INTEGER NOT NULL); INSERT INTO waste_reports VALUES (11, 4);');
    migrateL6ReportSubmissionId(legacyDb);
    migrateL6ReportSubmissionId(legacyDb);
    assert.equal(legacyDb.prepare('SELECT client_submission_id FROM waste_reports WHERE id=11').get().client_submission_id, null);
    legacyDb.prepare('INSERT INTO waste_reports(citizen_id,client_submission_id) VALUES(?,?)').run(4, 'same-id-123');
    assert.throws(() => legacyDb.prepare('INSERT INTO waste_reports(citizen_id,client_submission_id) VALUES(?,?)').run(4, 'same-id-123'));
    legacyDb.prepare('INSERT INTO waste_reports(citizen_id,client_submission_id) VALUES(?,?)').run(5, 'same-id-123');
    legacyDb.close();
  });

  it('returns the already-created report when a citizen retries one submission id', async () => {
    const makeForm = () => {
      const form = new FormData();
      form.append('category', 'Plastic Waste');
      form.append('description', 'Plastic waste near the south entrance.');
      form.append('latitude', '11.02');
      form.append('longitude', '78.04');
      form.append('clientSubmissionId', 'citizen-submit-retry-123');
      form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'report.png');
      return form;
    };
    const first = await fetch(`${base}/api/reports`, { method: 'POST', headers: { Cookie: citizenCookie }, body: makeForm() });
    assert.equal(first.status, 201);
    const reportId = (await first.json()).report.id;
    const retry = await fetch(`${base}/api/reports`, { method: 'POST', headers: { Cookie: citizenCookie }, body: makeForm() });
    assert.equal(retry.status, 200);
    const retryData = await retry.json();
    assert.equal(retryData.duplicate, true);
    assert.equal(retryData.report.id, reportId);
    const mine = await (await fetch(`${base}/api/reports/mine`, { headers: { Cookie: citizenCookie } })).json();
    assert.equal(mine.reports.filter((report) => report.id === reportId).length, 1);
  });

  it('runs citizen submission through assignment, recollection, resolution and citizen tracking', async () => {
    const submit = async () => {
      const form = new FormData();
      form.append('category', 'Plastic Waste');
      form.append('description', 'Plastic waste beside the community hall.');
      form.append('latitude', '11.0'); form.append('longitude', '78.0');
      form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'before.png');
      const response = await fetch(`${base}/api/reports`, { method: 'POST', headers: { Cookie: citizenCookie }, body: form });
      assert.equal(response.status, 201);
      return (await response.json()).report.id;
    };
    const reportId = await submit();
    const admin = (method, url, body) => fetch(`${base}${url}`, { method, headers: { Cookie: adminCookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const collector = (method, url, body) => fetch(`${base}${url}`, { method, headers: { Cookie: collectorCookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

    assert.equal((await admin('POST', `/api/admin/reports/${reportId}/review`)).status, 200);
    assert.equal((await admin('POST', `/api/admin/reports/${reportId}/verify`, {})).status, 200);
    assert.equal((await admin('PATCH', `/api/admin/workers/${collectorId}`, { availabilityStatus: 'available', maxActiveTasks: 3, supportedCategories: ['Plastic Waste'], isActive: true })).status, 200);
    let response = await admin('POST', `/api/admin/reports/${reportId}/assign`, { collectorId, reason: 'Clear the area around the hall.' });
    assert.equal(response.status, 200);
    let code = (await response.json()).report.assignmentQr.code;
    let dashboard = await (await collector('GET', '/api/collector/dashboard')).json();
    assert.equal(dashboard.tasks.find((task) => task.id === reportId).status, 'assigned');
    assert.equal((await collector('POST', `/api/collector/tasks/${reportId}/start`)).status, 409);
    assert.equal((await collector('POST', `/api/collector/tasks/${reportId}/verify-reference`, { reference: 'wrong-code' })).status, 400);
    assert.equal((await collector('POST', `/api/collector/tasks/${reportId}/verify-reference`, { reference: code })).status, 200);
    assert.equal((await collector('POST', `/api/collector/tasks/${reportId}/start`)).status, 200);

    const uploadProof = async () => {
      const form = new FormData();
      form.append('proofImage', new Blob([pngBytes], { type: 'image/png' }), 'after.png');
      form.append('notes', 'Collection completed and area swept.');
      return fetch(`${base}/api/collector/tasks/${reportId}/collect`, { method: 'POST', headers: { Cookie: collectorCookie }, body: form });
    };
    const incomplete = await fetch(`${base}/api/collector/tasks/${reportId}/collect`, { method: 'POST', headers: { Cookie: collectorCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ notes: 'No photo attached.' }) });
    assert.equal(incomplete.status, 400);
    assert.equal((await uploadProof()).status, 200);
    response = await admin('POST', `/api/admin/reports/${reportId}/request-recollection`, { reason: 'A visible pile remains near the curb.' });
    assert.equal(response.status, 200);
    let task = (await (await collector('GET', `/api/collector/tasks/${reportId}`)).json()).task;
    assert.match(task.recollectionReason, /visible pile/);
    assert.equal(task.proofImagePath, null);
    code = (await response.json()).report.assignmentQr.code;
    assert.ok(code);
    assert.equal((await collector('POST', `/api/collector/tasks/${reportId}/verify-reference`, { reference: code })).status, 200);
    assert.equal((await collector('POST', `/api/collector/tasks/${reportId}/start`)).status, 200);
    assert.equal((await uploadProof()).status, 200);
    response = await admin('GET', `/api/admin/reports/${reportId}`);
    const adminReport = (await response.json()).report;
    assert.equal(response.status, 200);
    assert.ok(adminReport.collection.proofImagePath);
    assert.equal(adminReport.collection.notes, 'Collection completed and area swept.');
    assert.equal((await admin('POST', `/api/admin/reports/${reportId}/resolve`, { notes: 'Evidence approved.' })).status, 200);
    assert.equal((await admin('POST', `/api/admin/reports/${reportId}/reopen`, { reason: 'bad' })).status, 400);
    assert.equal((await admin('POST', `/api/admin/reports/${reportId}/reopen`, { reason: 'Citizen reports waste remains.' })).status, 200);
    assert.equal((await admin('POST', `/api/admin/reports/${reportId}/resolve`, {})).status, 409);
    assert.equal((await fetch(`${base}/api/reports/${reportId}/dispute-collection`, { method: 'POST', headers: { Cookie: citizenCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'Still not cleared.' }) })).status, 409);

    const citizenResponse = await fetch(`${base}/api/reports/${reportId}`, { headers: { Cookie: citizenCookie } });
    const citizenText = await citizenResponse.text();
    const citizenReport = JSON.parse(citizenText).report;
    assert.equal(citizenReport.status, 'under_review');
    assert.ok(citizenReport.statusHistory.some((entry) => entry.action === 'reopened' && entry.performedByName === 'Admin'));
    assert.deepEqual(citizenReport.statusHistory.map((entry) => entry.action).filter((action) => ['assigned', 'collection_started', 'collected', 'recollection_requested', 'resolved'].includes(action)), ['assigned', 'collection_started', 'collected', 'recollection_requested', 'collection_started', 'collected', 'resolved']);
    assert.ok(!citizenText.includes('Collection completed and area swept.'));
    assert.ok(!citizenText.includes(code));

    const form = new FormData();
    form.append('category', 'Plastic Waste'); form.append('description', 'Plastic waste near the bus shelter.');
    form.append('latitude', '11.1'); form.append('longitude', '78.1'); form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'before.png');
    const created = await fetch(`${base}/api/reports`, { method: 'POST', headers: { Cookie: citizenCookie }, body: form });
    const partialReportId = (await created.json()).report.id;
    assert.equal((await admin('POST', `/api/admin/reports/${partialReportId}/review`)).status, 200);
    assert.equal((await admin('POST', `/api/admin/reports/${partialReportId}/verify`, {})).status, 200);
    response = await admin('POST', `/api/admin/reports/${partialReportId}/assign`, { collectorId, reason: 'Collect shelter litter.' });
    code = (await response.json()).report.assignmentQr.code;
    assert.equal((await collector('POST', `/api/collector/tasks/${partialReportId}/verify-reference`, { reference: code })).status, 200);
    assert.equal((await collector('POST', `/api/collector/tasks/${partialReportId}/start`)).status, 200);
    assert.equal((await collector('POST', `/api/collector/tasks/${partialReportId}/blocked`, { reason: ' ' })).status, 400);
    assert.equal((await collector('POST', `/api/collector/tasks/${partialReportId}/blocked`, { reason: 'Vehicle access blocked.' })).status, 200);
    const partialProof = new FormData();
    partialProof.append('proofImage', new Blob([pngBytes], { type: 'image/png' }), 'partial.png');
    partialProof.append('outcome', 'partial'); partialProof.append('reason', 'Large debris remains.');
    assert.equal((await fetch(`${base}/api/collector/tasks/${partialReportId}/collect`, { method: 'POST', headers: { Cookie: collectorCookie }, body: partialProof })).status, 200);
    let partialTask = (await (await collector('GET', `/api/collector/tasks/${partialReportId}`)).json()).task;
    assert.equal(partialTask.status, 'assigned');
    assert.equal(partialTask.collectionOutcome, 'partial');
    const partialHistory = partialTask.statusHistory;
    assert.ok(partialHistory.some((entry) => entry.action === 'collection_blocked' && entry.note === 'Vehicle access blocked.'));
    assert.ok(partialHistory.some((entry) => entry.action === 'partially_collected' && entry.note.includes('Large debris remains.')));
    const fullProof = new FormData(); fullProof.append('proofImage', new Blob([pngBytes], { type: 'image/png' }), 'after.png');
    assert.equal((await fetch(`${base}/api/collector/tasks/${partialReportId}/collect`, { method: 'POST', headers: { Cookie: collectorCookie }, body: fullProof })).status, 200);
    const partialCitizen = (await (await fetch(`${base}/api/reports/${partialReportId}`, { headers: { Cookie: citizenCookie } })).json()).report;
    assert.ok(partialCitizen.statusHistory.some((entry) => entry.action === 'partially_collected' && entry.performedByName === 'Collector' && entry.createdAt));
    assert.equal((await admin('POST', `/api/admin/reports/${partialReportId}/resolve`, {})).status, 200);
    const dispute = await fetch(`${base}/api/reports/${partialReportId}/dispute-collection`, { method: 'POST', headers: { Cookie: citizenCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'Waste remains behind the shelter.' }) });
    assert.equal(dispute.status, 200);
    const disputed = (await dispute.json()).report;
    assert.equal(disputed.status, 'under_review');
    assert.ok(disputed.statusHistory.some((entry) => entry.action === 'collection_disputed' && entry.performedByName === 'Citizen'));
  });
});
