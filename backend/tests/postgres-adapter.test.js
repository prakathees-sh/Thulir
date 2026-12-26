import test from 'node:test';
import assert from 'node:assert/strict';
import { toPostgresQuery } from '../src/db/query.js';

test('translates positional placeholders, case-insensitive email matching, and generated ids', () => {
  const query = toPostgresQuery('SELECT id FROM users WHERE email = ? COLLATE NOCASE', ['A@B.test']);
  assert.equal(query.text, 'SELECT id FROM users WHERE LOWER(email) = LOWER($1)');
  assert.deepEqual(query.params, ['A@B.test']);

  const insert = toPostgresQuery('INSERT INTO users(full_name) VALUES(?)', ['Ada']);
  assert.equal(insert.text, 'INSERT INTO users(full_name) VALUES($1) RETURNING id');
});

test('translates SQLite named parameters and INSERT OR IGNORE', () => {
  const query = toPostgresQuery('INSERT OR IGNORE INTO team_coverage_zones(team_id,zone_name) VALUES(@team,@zone)', {
    team: 4,
    zone: 'North',
  });
  assert.equal(query.text, 'INSERT INTO team_coverage_zones(team_id,zone_name) VALUES($1,$2) ON CONFLICT DO NOTHING');
  assert.deepEqual(query.params, [4, 'North']);
});

test('migrates an isolated PostgreSQL schema and checks application table relationships', { skip: !process.env.THULIR_PG_TEST_URL }, async () => {
  const { randomUUID } = await import('node:crypto');
  const { PostgresDatabase } = await import('../src/db/postgres.js');
  const { applyPostgresMigrations } = await import('../src/db/postgresMigrations.js');
  const schema = `thulir_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new PostgresDatabase(process.env.THULIR_PG_TEST_URL, { max: 2 });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.close();
  const db = new PostgresDatabase(process.env.THULIR_PG_TEST_URL, { max: 2, schema });
  try {
    await applyPostgresMigrations(db);
    const citizen = await db.query("INSERT INTO users(full_name,email,role) VALUES('Integration Citizen','pg-citizen@thulir.test','citizen') RETURNING id");
    const adminUser = await db.query("INSERT INTO users(full_name,email,role) VALUES('Integration Admin','pg-admin@thulir.test','admin') RETURNING id");
    const collector = await db.query("INSERT INTO users(full_name,email,role) VALUES('Integration Collector','pg-collector@thulir.test','collector') RETURNING id");
    const org = await db.query("INSERT INTO organizations(name,type,latitude,longitude) VALUES('Integration Municipality','municipality',11.0,78.0) RETURNING id");
    const team = await db.query("INSERT INTO workforce_teams(name,organization_id,primary_zone,specialization) VALUES('Integration Team',$1,'North','collection') RETURNING id", [org.rows[0].id]);
    const report = await db.query("INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path) VALUES($1,'Plastic Waste','Controlled PostgreSQL integration report',11.1,78.1,'/uploads/reports/controlled.jpg') RETURNING id", [citizen.rows[0].id]);
    await db.query("INSERT INTO report_assignments(report_id,collector_id,assigned_by,team_id) VALUES($1,$2,$3,$4)", [report.rows[0].id, collector.rows[0].id, adminUser.rows[0].id, team.rows[0].id]);
    const facility = await db.query("INSERT INTO facilities(name,type) VALUES('Integration Facility','recycling_center') RETURNING id");
    await db.query("INSERT INTO collection_records(report_id,collector_id,facility_id,status) VALUES($1,$2,$3,'verified')", [report.rows[0].id, collector.rows[0].id, facility.rows[0].id]);
    await db.query("INSERT INTO reward_events(citizen_id,client_event_id,source,report_id,category,status,points) VALUES($1,'pg-fixture','facility_receipt',$2,'Plastic Waste','confirmed',10)", [citizen.rows[0].id, report.rows[0].id]);
    const verification = await db.query(`SELECT
      (SELECT COUNT(*)::integer FROM users) AS users,
      (SELECT COUNT(*)::integer FROM waste_reports) AS reports,
      (SELECT COUNT(*)::integer FROM report_assignments) AS assignments,
      (SELECT COUNT(*)::integer FROM facilities) AS facilities,
      (SELECT SUM(points)::integer FROM reward_events WHERE status='confirmed') AS points`);
    assert.deepEqual(verification.rows[0], { users: 3, reports: 1, assignments: 1, facilities: 1, points: 10 });
  } finally {
    await db.close();
    const cleanup = new PostgresDatabase(process.env.THULIR_PG_TEST_URL, { max: 1 });
    await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
    await cleanup.close();
  }
});

test('production database initialization requires PostgreSQL and accepts a disposable PostgreSQL database', { skip: !process.env.THULIR_PG_TEST_URL }, async () => {
  const { randomUUID } = await import('node:crypto');
  const { spawn, spawnSync } = await import('node:child_process');
  const { once } = await import('node:events');
  const { createServer } = await import('node:net');
  const { PostgresDatabase } = await import('../src/db/postgres.js');
  const databaseName = `thulir_start_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const admin = new PostgresDatabase(process.env.THULIR_PG_TEST_URL, { max: 1 });
  const parsedUrl = new URL(process.env.THULIR_PG_TEST_URL);
  parsedUrl.pathname = `/${databaseName}`;
  const startupUrl = parsedUrl.toString();
  try {
    await admin.query(`CREATE DATABASE "${databaseName}"`);
    const moduleCall = `import('./src/db/index.js').then(async ({initializeApplicationDatabase,closeDatabase})=>{const db=await initializeApplicationDatabase();if(db.kind!=='postgres')process.exitCode=2;await closeDatabase()}).catch(error=>{console.error(error.message);process.exitCode=1})`;
    const missing = spawnSync(process.execPath, ['--input-type=module', '-e', moduleCall], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: '' },
    });
    assert.notEqual(missing.status, 0);
    assert.match(`${missing.stderr}${missing.stdout}`, /DATABASE_URL is required in production/);
    const malformedSecret = 'm3-connection-secret-sentinel';
    const malformed = spawnSync(process.execPath, ['--input-type=module', '-e', moduleCall], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: `postgresql://user:${malformedSecret}@127.0.0.1:not-a-port/missing` },
    });
    const malformedOutput = `${malformed.stderr}${malformed.stdout}`;
    assert.notEqual(malformed.status, 0);
    assert.match(malformedOutput, /DATABASE_URL must be a valid PostgreSQL connection URL/);
    assert.equal(malformedOutput.includes(malformedSecret), false);
    const invalid = spawnSync(process.execPath, ['--input-type=module', '-e', moduleCall], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: 'postgresql://missing:missing@127.0.0.1:1/missing', PGCONNECT_TIMEOUT: '1' },
    });
    assert.notEqual(invalid.status, 0);
    assert.match(`${invalid.stderr}${invalid.stdout}`, /ECONNREFUSED|Connection terminated|timeout/i);
    const portProbe = createServer();
    await new Promise((resolve) => portProbe.listen(0, '127.0.0.1', resolve));
    const port = portProbe.address().port;
    await new Promise((resolve, reject) => portProbe.close((error) => error ? reject(error) : resolve()));
    const serverProcess = spawn(process.execPath, ['src/server.js'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: startupUrl, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let startupOutput = '';
    serverProcess.stdout.setEncoding('utf8').on('data', (chunk) => { startupOutput += chunk; });
    serverProcess.stderr.setEncoding('utf8').on('data', (chunk) => { startupOutput += chunk; });
    try {
      let health;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (serverProcess.exitCode !== null) break;
        try { health = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(250) }); } catch { /* wait for the listener */ }
        if (health) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      assert.ok(health, `Production server did not become reachable. ${startupOutput}`);
      assert.equal(health.status, 200);
      const healthBody = await health.json();
      assert.equal(healthBody.database.engine, 'postgres');
      assert.equal(healthBody.database.schemaReady, true);
    } finally {
      if (serverProcess.exitCode === null) {
        serverProcess.kill('SIGTERM');
        await once(serverProcess, 'exit');
      }
    }
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.close();
  }
});

test('runs PostgreSQL-backed citizen, dispatch, facility, reward, analytics, and auth HTTP workflows', { skip: !process.env.THULIR_PG_TEST_URL }, async () => {
  const { randomUUID } = await import('node:crypto');
  const { PostgresDatabase } = await import('../src/db/postgres.js');
  const schema = `thulir_http_${randomUUID().replaceAll('-', '')}`;
  const admin = new PostgresDatabase(process.env.THULIR_PG_TEST_URL, { max: 2 });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.close();

  const original = { nodeEnv: process.env.NODE_ENV, databaseUrl: process.env.DATABASE_URL, schema: process.env.THULIR_PG_TEST_SCHEMA };
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = process.env.THULIR_PG_TEST_URL;
  process.env.THULIR_PG_TEST_SCHEMA = schema;
  let server;
  let closeDatabase;
  try {
    const [{ default: app }, databaseModule, { hashPassword }] = await Promise.all([
      import('../src/app.js'),
      import('../src/db/index.js'),
      import('../src/utils/auth.js'),
    ]);
    closeDatabase = databaseModule.closeDatabase;
    const db = await databaseModule.initializeApplicationDatabase();
    const adminUser = await db.query("INSERT INTO users(full_name,email,password_hash,role,status) VALUES('HTTP Admin','http-admin@thulir.test',$1,'admin','active') RETURNING id", [hashPassword('integration-password')]);
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = async (route, method = 'GET', body, cookie) => {
      const response = await fetch(`${base}${route}`, {
        method,
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(cookie ? { cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { response, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';', 1)[0] };
    };

    const registration = await call('/api/auth/register', 'POST', { fullName: 'HTTP Citizen', email: 'http-citizen@thulir.test', password: 'citizen-password' });
    assert.equal(registration.response.status, 201);
    assert.equal(registration.body.user.role, 'citizen');
    assert.ok(registration.cookie);
    const me = await call('/api/auth/me', 'GET', undefined, registration.cookie);
    assert.equal(me.response.status, 200);
    assert.equal(me.body.user.email, 'http-citizen@thulir.test');
    const logout = await call('/api/auth/logout', 'POST', {}, registration.cookie);
    assert.equal(logout.response.status, 200);
    assert.equal((await call('/api/auth/me', 'GET', undefined, registration.cookie)).response.status, 401);

    const request = await call('/api/auth/admin-requests', 'POST', { fullName: 'Approved Admin', email: 'approved-admin@thulir.test', password: 'approved-password', confirmPassword: 'approved-password' });
    assert.equal(request.response.status, 201);
    const login = await call('/api/auth/admin-login', 'POST', { email: 'http-admin@thulir.test', password: 'integration-password' });
    assert.equal(login.response.status, 200);
    assert.equal(login.body.user.id, Number(adminUser.rows[0].id));
    const accounts = await call('/api/admin/accounts', 'GET', undefined, login.cookie);
    assert.equal(accounts.response.status, 200);
    const pending = accounts.body.requests.find((row) => row.email === 'approved-admin@thulir.test');
    assert.ok(pending);
    const decision = await call(`/api/admin/accounts/requests/${pending.id}/decision`, 'POST', { decision: 'approve' }, login.cookie);
    assert.equal(decision.response.status, 200);
    assert.equal(decision.body.request.status, 'approved');

    const reportCitizen = await call('/api/auth/register', 'POST', { fullName: 'Report Citizen', email: 'report-citizen@thulir.test', password: 'citizen-password' });
    const form = new FormData();
    form.set('category', 'Plastic Waste');
    form.set('description', 'A controlled PostgreSQL integration report.');
    form.set('latitude', '11.25');
    form.set('longitude', '78.25');
    form.set('clientSubmissionId', 'pg-report-submission-001');
    form.set('image', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'controlled.jpg');
    const submitted = await fetch(`${base}/api/reports`, { method: 'POST', headers: { cookie: reportCitizen.cookie }, body: form });
    const submittedBody = await submitted.json();
    assert.equal(submitted.status, 201);
    assert.equal(submittedBody.report.latitude, 11.25);
    const mine = await call('/api/reports/mine', 'GET', undefined, reportCitizen.cookie);
    assert.equal(mine.response.status, 200);
    assert.equal(mine.body.reports.length, 1);
    const details = await call(`/api/reports/${submittedBody.report.id}`, 'GET', undefined, reportCitizen.cookie);
    assert.equal(details.response.status, 200);
    assert.equal(details.body.report.statusHistory[0].action, 'submitted');
    const review = await call(`/api/admin/reports/${submittedBody.report.id}/review`, 'POST', {}, login.cookie);
    assert.equal(review.response.status, 200);
    const verifiedReport = await call(`/api/admin/reports/${submittedBody.report.id}/verify`, 'POST', {}, login.cookie);
    assert.equal(verifiedReport.response.status, 200);
    const duplicateForm = new FormData();
    duplicateForm.set('category', 'Plastic Waste');
    duplicateForm.set('description', 'Nearby duplicate for PostgreSQL relationship coverage.');
    duplicateForm.set('latitude', '11.25001');
    duplicateForm.set('longitude', '78.25001');
    duplicateForm.set('image', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'duplicate.jpg');
    const duplicateSubmission = await fetch(`${base}/api/reports`, { method: 'POST', headers: { cookie: reportCitizen.cookie }, body: duplicateForm });
    assert.equal(duplicateSubmission.status, 201);
    const duplicateReportBody = await duplicateSubmission.json();
    const duplicateSuggestions = await call(`/api/admin/reports/${submittedBody.report.id}/duplicates`, 'GET', undefined, login.cookie);
    assert.equal(duplicateSuggestions.response.status, 200);
    assert.ok(duplicateSuggestions.body.suggestions.some((row) => row.reportId === duplicateReportBody.report.id));
    const duplicateDecision = await call(`/api/admin/reports/${submittedBody.report.id}/duplicates/${duplicateReportBody.report.id}`, 'POST', { action: 'mark', relationshipType: 'duplicate', note: 'Same local integration location.' }, login.cookie);
    assert.equal(duplicateDecision.response.status, 200);
    const reportList = await call('/api/admin/reports', 'GET', undefined, login.cookie);
    assert.equal(reportList.response.status, 200);
    assert.ok(reportList.body.reports.some((row) => row.id === submittedBody.report.id));
    const reportAdminDetails = await call(`/api/admin/reports/${submittedBody.report.id}`, 'GET', undefined, login.cookie);
    assert.equal(reportAdminDetails.response.status, 200);
    const imageReview = await call(`/api/admin/reports/${submittedBody.report.id}/image-review`, 'GET', undefined, login.cookie);
    assert.equal(imageReview.response.status, 200);
    assert.equal(imageReview.body.imageReview.reviewStatus, 'pending');
    const imageReviewComplete = await call(`/api/admin/reports/${submittedBody.report.id}/image-review/complete`, 'POST', { decision: 'no_concern', notes: 'Controlled PostgreSQL image review.' }, login.cookie);
    assert.equal(imageReviewComplete.response.status, 200);
    assert.equal(imageReviewComplete.body.reviewStatus, 'completed');
    assert.equal((await call('/api/admin/reports', 'GET', undefined, reportCitizen.cookie)).response.status, 403);
    assert.equal((await call('/api/admin/dashboard', 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call('/api/admin/collectors', 'GET', undefined, login.cookie)).response.status, 200);
    const priority = await call(`/api/admin/reports/${submittedBody.report.id}/priority`, 'PATCH', { severityLevel: 'high', nearSensitiveLocation: true }, login.cookie);
    assert.equal(priority.response.status, 200);
    const priorityOverride = await call(`/api/admin/reports/${submittedBody.report.id}/priority/override`, 'POST', { overrideLevel: 'critical', reason: 'Elevated public safety concern.' }, login.cookie);
    assert.equal(priorityOverride.response.status, 200);
    const organization = await db.query("INSERT INTO organizations(name,type,latitude,longitude) VALUES('HTTP Municipality','municipality',11.0,78.0) RETURNING id");
    const orgId = organization.rows[0].id;
    const organizationUser = await db.query("INSERT INTO users(full_name,email,password_hash,role,status,organization_id) VALUES('HTTP Organization','http-organization@thulir.test',$1,'organization','active',$2) RETURNING id", [hashPassword('organization-password'), orgId]);
    const collector = await db.query("INSERT INTO users(full_name,email,password_hash,role,status) VALUES('HTTP Collector','http-collector@thulir.test',$1,'collector','active') RETURNING id", [hashPassword('collector-password')]);
    const team = await db.query("INSERT INTO workforce_teams(name,organization_id,primary_zone,specialization) VALUES('HTTP Team',$1,'Central','collection') RETURNING id", [orgId]);
    await db.query("UPDATE waste_reports SET status='assigned',assigned_collector_id=$1 WHERE id=$2", [collector.rows[0].id, submittedBody.report.id]);
    const dispatch = await db.query("INSERT INTO report_assignments(report_id,collector_id,assigned_by,team_id,organization_id,acceptance_status) VALUES($1,$2,$3,$4,$5,'pending') RETURNING id", [submittedBody.report.id, collector.rows[0].id, adminUser.rows[0].id, team.rows[0].id, orgId]);
    const organizationLogin = await call('/api/auth/login', 'POST', { email: 'http-organization@thulir.test', password: 'organization-password' });
    assert.equal(organizationLogin.response.status, 200);
    const dispatches = await call('/api/organization/dispatches', 'GET', undefined, organizationLogin.cookie);
    assert.equal(dispatches.response.status, 200);
    assert.equal(dispatches.body.dispatches[0].acceptanceStatus, 'pending');
    const accepted = await call(`/api/organization/dispatches/${dispatch.rows[0].id}/respond`, 'POST', { status: 'accepted' }, organizationLogin.cookie);
    assert.equal(accepted.response.status, 200);
    assert.equal(accepted.body.acceptanceStatus, 'accepted');
    await db.query("UPDATE report_assignments SET verification_code='THULIR-PG-COLLECTOR-REF' WHERE id=$1", [dispatch.rows[0].id]);
    const collectorLogin = await call('/api/auth/login', 'POST', { email: 'http-collector@thulir.test', password: 'collector-password' });
    assert.equal(collectorLogin.response.status, 200);
    const collectorTasks = await call('/api/collector/assignments', 'GET', undefined, collectorLogin.cookie);
    assert.equal(collectorTasks.response.status, 200);
    assert.equal(collectorTasks.body.assignments[0].id, submittedBody.report.id);
    const reference = await call(`/api/collector/tasks/${submittedBody.report.id}/verify-reference`, 'POST', { reference: 'THULIR-PG-COLLECTOR-REF' }, collectorLogin.cookie);
    assert.equal(reference.response.status, 200);
    const started = await call(`/api/collector/tasks/${submittedBody.report.id}/start`, 'POST', {}, collectorLogin.cookie);
    assert.equal(started.response.status, 200);
    const proof = new FormData();
    proof.set('notes', 'Collected during PostgreSQL integration test.');
    proof.set('proofImage', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'proof.jpg');
    const collected = await fetch(`${base}/api/collector/tasks/${submittedBody.report.id}/collect`, { method: 'POST', headers: { cookie: collectorLogin.cookie }, body: proof });
    assert.equal(collected.status, 200);
    assert.equal((await collected.json()).task.status, 'collected');
    const recollection = await call(`/api/admin/reports/${submittedBody.report.id}/request-recollection`, 'POST', { reason: 'Controlled repeat verification.' }, login.cookie);
    assert.equal(recollection.response.status, 200);
    const newReference = await db.query('SELECT verification_code FROM report_assignments WHERE report_id=$1 AND is_active=1 ORDER BY id DESC LIMIT 1', [submittedBody.report.id]);
    assert.ok(newReference.rows[0].verification_code);
    const recollectionReference = await call(`/api/collector/tasks/${submittedBody.report.id}/verify-reference`, 'POST', { reference: newReference.rows[0].verification_code }, collectorLogin.cookie);
    assert.equal(recollectionReference.response.status, 200);
    assert.equal((await call(`/api/collector/tasks/${submittedBody.report.id}/start`, 'POST', {}, collectorLogin.cookie)).response.status, 200);
    const recollectionProof = new FormData();
    recollectionProof.set('notes', 'Repeat collection proof for PostgreSQL integration test.');
    recollectionProof.set('proofImage', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'recollection-proof.jpg');
    const recollected = await fetch(`${base}/api/collector/tasks/${submittedBody.report.id}/collect`, { method: 'POST', headers: { cookie: collectorLogin.cookie }, body: recollectionProof });
    assert.equal(recollected.status, 200);
    const createdTeam = await call('/api/admin/workforce/teams', 'POST', { name: 'HTTP API Team', organizationId: orgId, primaryZone: 'Karur', zones: ['North'], specialization: 'general_collection', taskCapacity: 3 }, login.cookie);
    assert.equal(createdTeam.response.status, 201);
    assert.equal((await call('/api/admin/workforce/teams', 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call(`/api/admin/workforce/teams/${createdTeam.body.team.id}/history`, 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call(`/api/admin/workforce/teams/${createdTeam.body.team.id}`, 'PATCH', { availability: 'available', taskCapacity: 4 }, login.cookie)).response.status, 200);
    const createdWorker = await call('/api/admin/workers', 'POST', { fullName: 'HTTP API Worker', email: 'http-api-worker@thulir.test', workerRole: 'Collection Worker', teamId: createdTeam.body.team.id }, login.cookie);
    assert.equal(createdWorker.response.status, 201);
    const workforceWorkerUpdate = await call(`/api/admin/workers/${collector.rows[0].id}`, 'PATCH', { teamId: createdTeam.body.team.id, workerRole: 'Collection Worker', availabilityStatus: 'available' }, login.cookie);
    assert.equal(workforceWorkerUpdate.response.status, 200);
    const shiftStart = new Date(Date.now() + 86400000).toISOString();
    const shiftEnd = new Date(Date.now() + 90000000).toISOString();
    const shift = await call('/api/admin/shifts', 'POST', { workerId: createdWorker.body.worker.id, startsAt: shiftStart, endsAt: shiftEnd, kind: 'shift' }, login.cookie);
    assert.equal(shift.response.status, 201);
    const shifts = await call(`/api/admin/shifts?workerId=${createdWorker.body.worker.id}`, 'GET', undefined, login.cookie);
    assert.equal(shifts.response.status, 200);
    assert.equal(shifts.body.shifts[0].id, shift.body.shift.id);
    const updatedShift = await call(`/api/admin/shifts/${shift.body.shift.id}`, 'PATCH', { note: 'Updated test shift.' }, login.cookie);
    assert.equal(updatedShift.response.status, 200);
    assert.equal((await call('/api/admin/workforce', 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call('/api/admin/workforce/summary', 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call('/api/admin/workforce/coverage-map', 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call('/api/admin/workers', 'GET', undefined, login.cookie)).response.status, 200);
    const collectorSchedule = await call('/api/collector/schedule', 'GET', undefined, collectorLogin.cookie);
    assert.equal(collectorSchedule.response.status, 200);
    await db.query("UPDATE waste_reports SET status='under_review',verification_status='verified' WHERE id=$1", [duplicateReportBody.report.id]);
    const teamDispatch = await call(`/api/admin/reports/${duplicateReportBody.report.id}/dispatch`, 'POST', { teamId: createdTeam.body.team.id, collectorId: collector.rows[0].id, instructions: 'Collect the reported plastic waste.' }, login.cookie);
    assert.equal(teamDispatch.response.status, 201);
    const queue = await call('/api/admin/dispatch-queue?status=pending_acceptance', 'GET', undefined, login.cookie);
    assert.ok(queue.body.queue.some((row) => row.id === duplicateReportBody.report.id));
    const collectorAcceptance = await call(`/api/collector/tasks/${duplicateReportBody.report.id}/respond`, 'POST', { status: 'accepted' }, collectorLogin.cookie);
    assert.equal(collectorAcceptance.response.status, 200);
    const createdOrganization = await call('/api/admin/organizations', 'POST', { name: 'HTTP API Recycler', type: 'ngo', latitude: 11.2, longitude: 78.2, district: 'Karur', serviceDistricts: ['Karur'], serviceRadiusKm: 100, supportedCategories: ['Plastic Waste'], availability: 'available', isActive: true, verificationStatus: 'verified' }, login.cookie);
    assert.equal(createdOrganization.response.status, 201);
    const organizationList = await call('/api/admin/organizations', 'GET', undefined, login.cookie);
    assert.ok(organizationList.body.organizations.some((row) => row.id === createdOrganization.body.organization.id));
    const organizationUpdate = await call(`/api/admin/organizations/${createdOrganization.body.organization.id}`, 'PATCH', { availability: 'busy' }, login.cookie);
    assert.equal(organizationUpdate.response.status, 200);
    const recommendations = await call(`/api/admin/reports/${submittedBody.report.id}/recommendations`, 'GET', undefined, login.cookie);
    assert.equal(recommendations.response.status, 200);
    assert.ok(recommendations.body.organizations.ngos.some((row) => row.id === createdOrganization.body.organization.id));
    const organizationAccount = await db.query("INSERT INTO users(full_name,email,password_hash,role,status,organization_id) VALUES('HTTP API Organization','http-api-organization@thulir.test',$1,'organization','active',$2) RETURNING id", [hashPassword('organization-password'), createdOrganization.body.organization.id]);
    assert.ok(organizationAccount.rows[0].id);
    const requested = await call(`/api/admin/reports/${submittedBody.report.id}/organization-requests`, 'POST', { organizationIds: [createdOrganization.body.organization.id], message: 'Please coordinate this controlled test report.' }, login.cookie);
    assert.equal(requested.response.status, 201);
    const organizationAccountLogin = await call('/api/auth/login', 'POST', { email: 'http-api-organization@thulir.test', password: 'organization-password' });
    const organizationRequests = await call('/api/organization/requests', 'GET', undefined, organizationAccountLogin.cookie);
    assert.equal(organizationRequests.response.status, 200);
    const organizationRequest = organizationRequests.body.requests.find((row) => row.id === requested.body.requestIds[0]);
    assert.ok(organizationRequest);
    const organizationResponse = await call(`/api/organization/requests/${organizationRequest.id}`, 'PATCH', { status: 'accepted', responseNote: 'Accepted for integration coverage.' }, organizationAccountLogin.cookie);
    assert.equal(organizationResponse.response.status, 200);
    const facilityCreated = await call('/api/admin/facilities', 'POST', { name: 'HTTP Recycling Point', type: 'recycling_center', address: 'Controlled test address', latitude: 11.3, longitude: 78.3, acceptedMaterials: ['Plastic Waste'], status: 'operational', approvalStatus: 'approved', verificationStatus: 'verified', publicDropoff: true, isActive: true, facilityType: 'recycling_centre', capacityKg: 100, capacityAvailableKg: 100 }, login.cookie);
    assert.equal(facilityCreated.response.status, 201);
    const facilityId = facilityCreated.body.facility.id;
    const facilityList = await call('/api/admin/facilities', 'GET', undefined, login.cookie);
    assert.equal(facilityList.response.status, 200);
    assert.ok(facilityList.body.facilities.some((row) => row.id === facilityId));
    const facilityUpdate = await call(`/api/admin/facilities/${facilityId}`, 'PATCH', { capacityAvailableKg: 90 }, login.cookie);
    assert.equal(facilityUpdate.response.status, 200);
    const facilityHistory = await call(`/api/admin/facilities/${facilityId}/history`, 'GET', undefined, login.cookie);
    assert.equal(facilityHistory.response.status, 200);
    assert.ok(facilityHistory.body.changes.length >= 2);
    const publicFacilities = await call('/api/facilities');
    assert.equal(publicFacilities.response.status, 200);
    assert.ok(publicFacilities.body.facilities.some((site) => site.id === facilityId));
    const collectedAt = new Date().toISOString();
    const receipt = await call(`/api/admin/reports/${submittedBody.report.id}/facility-receipt`, 'POST', { facilityId, action: 'receive', actualWeightKg: 2.5 }, login.cookie);
    assert.equal(receipt.response.status, 201);
    assert.equal(receipt.body.receipt.status, 'received');
    assert.equal(receipt.body.reward.status, 'confirmed');
    const facilityProcessing = await call(`/api/admin/facility-receipts/${receipt.body.receipt.id}/process`, 'POST', { clientEventId: 'pg-process-event-001', actualWeightKg: 1.25, note: 'Measured test processing.' }, login.cookie);
    assert.equal(facilityProcessing.response.status, 201);
    const processingRetry = await call(`/api/admin/facility-receipts/${receipt.body.receipt.id}/process`, 'POST', { clientEventId: 'pg-process-event-001', actualWeightKg: 1.25, note: 'Measured test processing.' }, login.cookie);
    assert.equal(processingRetry.response.status, 200);
    assert.equal(processingRetry.body.duplicate, true);
    const excessProcessing = await call(`/api/admin/facility-receipts/${receipt.body.receipt.id}/process`, 'POST', { clientEventId: 'pg-process-event-002', actualWeightKg: 2, note: 'Must exceed received amount.' }, login.cookie);
    assert.equal(excessProcessing.response.status, 409);
    assert.equal((await call('/api/admin/facility-operations', 'GET', undefined, login.cookie)).response.status, 200);
    assert.equal((await call('/api/admin/facility-processing', 'GET', undefined, login.cookie)).response.status, 200);
    const resolvedReport = await call(`/api/admin/reports/${submittedBody.report.id}/resolve`, 'POST', { notes: 'Facility receipt and processing verified.' }, login.cookie);
    assert.equal(resolvedReport.response.status, 200);
    assert.equal(resolvedReport.body.report.status, 'resolved');
    const reopened = await call(`/api/admin/reports/${submittedBody.report.id}/reopen`, 'POST', { reason: 'Controlled reopen verification.' }, login.cookie);
    assert.equal(reopened.response.status, 200);
    assert.equal(reopened.body.report.status, 'under_review');
    const facilityDeactivate = await call(`/api/admin/facilities/${facilityId}/deactivate`, 'POST', {}, login.cookie);
    assert.equal(facilityDeactivate.response.status, 200);
    const thirdForm = new FormData();
    thirdForm.set('category', 'Organic Waste');
    thirdForm.set('description', 'Controlled report to verify PostgreSQL rejection.');
    thirdForm.set('latitude', '11.4');
    thirdForm.set('longitude', '78.4');
    thirdForm.set('image', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'rejected.jpg');
    const thirdSubmission = await fetch(`${base}/api/reports`, { method: 'POST', headers: { cookie: reportCitizen.cookie }, body: thirdForm });
    assert.equal(thirdSubmission.status, 201);
    const thirdReportBody = await thirdSubmission.json();
    const rejection = await call(`/api/admin/reports/${thirdReportBody.report.id}/reject`, 'POST', { reason: 'Rejected in controlled PostgreSQL integration.' }, login.cookie);
    assert.equal(rejection.response.status, 200);
    const analytics = await call('/api/admin/analytics?trend=weekly', 'GET', undefined, login.cookie);
    assert.equal(analytics.response.status, 200);
    assert.equal(analytics.body.trends.granularity, 'weekly');
    assert.equal(analytics.body.summary.totalReports, 2);
    const rewardsAfterReceipt = await call('/api/rewards/me', 'GET', undefined, reportCitizen.cookie);
    assert.equal(rewardsAfterReceipt.response.status, 200);
    assert.equal(rewardsAfterReceipt.body.summary.confirmedPoints, 10);
    const estimate = await call('/api/rewards/estimates', 'POST', { eventId: 'pg-reward-event-001', category: 'Plastic Waste' }, reportCitizen.cookie);
    assert.equal(estimate.response.status, 201);
    assert.equal(estimate.body.event.status, 'pending');
    const pendingRewards = await call('/api/admin/rewards/pending', 'GET', undefined, login.cookie);
    const rewardEvent = pendingRewards.body.events.find((event) => event.client_event_id === 'pg-reward-event-001');
    assert.ok(rewardEvent);
    const reviewed = await call(`/api/admin/rewards/events/${rewardEvent.id}/review`, 'POST', { action: 'confirm', note: 'Controlled integration verification.' }, login.cookie);
    assert.equal(reviewed.response.status, 200);
    assert.equal(reviewed.body.status, 'confirmed');
    const rewardsAfter = await call('/api/rewards/me', 'GET', undefined, reportCitizen.cookie);
    assert.equal(rewardsAfter.body.summary.confirmedPoints, 20);
    await call('/api/rewards/settings', 'PATCH', { displayName: 'Hidden Citizen', leaderboardOptOut: true }, reportCitizen.cookie);
    const leaderboard = await call('/api/rewards/leaderboard?period=all_time');
    assert.equal(leaderboard.response.status, 200);
    assert.equal(leaderboard.body.entries.some((entry) => entry.displayName === 'Hidden Citizen'), false);
    const mediaUrl = 'https://unmapped.private.blob.vercel-storage.com/test/authorization.jpg';
    assert.equal((await call(`/api/media?url=${encodeURIComponent(mediaUrl)}`)).response.status, 401);
    assert.equal((await call(`/api/media?url=${encodeURIComponent(mediaUrl)}`, 'GET', undefined, reportCitizen.cookie)).response.status, 404);
    const authorizedMediaUrl = 'https://mapped.private.blob.vercel-storage.com/test/authorized.jpg';
    await db.query('UPDATE waste_reports SET image_path=$1 WHERE id=$2', [authorizedMediaUrl, submittedBody.report.id]);
    let privateBlobReadCount = 0;
    app.set('privateBlobReader', async () => {
      privateBlobReadCount += 1;
      return { statusCode: 200, blob: { contentType: 'text/plain', size: 18 }, stream: new Blob(['test private media']).stream() };
    });
    const authorizedMedia = await fetch(`${base}/api/media?url=${encodeURIComponent(authorizedMediaUrl)}`, { headers: { cookie: reportCitizen.cookie } });
    assert.equal(authorizedMedia.status, 200);
    assert.equal(await authorizedMedia.text(), 'test private media');
    const otherCitizen = await call('/api/auth/register', 'POST', { fullName: 'Other Media Citizen', email: 'other-media-citizen@thulir.test', password: 'citizen-password' });
    const deniedMedia = await fetch(`${base}/api/media?url=${encodeURIComponent(authorizedMediaUrl)}`, { headers: { cookie: otherCitizen.cookie } });
    assert.equal(deniedMedia.status, 404);
    assert.equal(privateBlobReadCount, 1);
    const missingMediaUrl = 'https://mapped.private.blob.vercel-storage.com/test/missing.jpg';
    await db.query('UPDATE waste_reports SET image_path=$1 WHERE id=$2', [missingMediaUrl, submittedBody.report.id]);
    app.set('privateBlobReader', async () => ({ statusCode: 404 }));
    const missingMedia = await fetch(`${base}/api/media?url=${encodeURIComponent(missingMediaUrl)}`, { headers: { cookie: reportCitizen.cookie } });
    assert.equal(missingMedia.status, 404);
    const failedMediaUrl = 'https://mapped.private.blob.vercel-storage.com/test/provider-failure.jpg';
    await db.query('UPDATE waste_reports SET image_path=$1 WHERE id=$2', [failedMediaUrl, submittedBody.report.id]);
    app.set('privateBlobReader', async () => { throw new Error('Mock Blob provider unavailable'); });
    const failedMedia = await fetch(`${base}/api/media?url=${encodeURIComponent(failedMediaUrl)}`, { headers: { cookie: reportCitizen.cookie } });
    assert.equal(failedMedia.status, 500);
    assert.equal((await failedMedia.json()).code, 'INTERNAL_ERROR');
    app.set('privateBlobReader', null);

    const health = await call('/api/health');
    assert.equal(health.response.status, 200);
    assert.equal(health.body.database.engine, 'postgres');
    const imageName = submittedBody.report.imagePath.split('/').at(-1);
    await (await import('node:fs/promises')).rm(new URL(`../uploads/reports/${imageName}`, import.meta.url), { force: true });
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (closeDatabase) await closeDatabase();
    process.env.NODE_ENV = original.nodeEnv;
    if (original.databaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = original.databaseUrl;
    if (original.schema === undefined) delete process.env.THULIR_PG_TEST_SCHEMA; else process.env.THULIR_PG_TEST_SCHEMA = original.schema;
    const cleanup = new PostgresDatabase(process.env.THULIR_PG_TEST_URL, { max: 1 });
    await cleanup.query(`DROP SCHEMA "${schema}" CASCADE`);
    await cleanup.close();
  }
});
