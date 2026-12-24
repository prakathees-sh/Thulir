import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('M7 advisory image review', () => {
  let tmpDir, server, base, closeDatabase, adminCookie, citizenCookie, collectorCookie;
  const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

  before(async () => {
    delete process.env.IMAGE_AUTHENTICITY_PROVIDER_MODULE;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecotrack-m7-image-review-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db');
    process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';
    const dbMod = await import('../src/db/index.js');
    closeDatabase = dbMod.closeDatabase;
    const db = dbMod.initializeDatabase();
    const { hashPassword } = await import('../src/utils/auth.js');
    const password = hashPassword('ImageReviewPass123!');
    db.prepare('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)').run('Admin', 'admin@m7-image.local', password, 'admin');
    db.prepare('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)').run('Collector', 'collector@m7-image.local', password, 'collector');
    const { default: app } = await import('../src/app.js');
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    base = `http://127.0.0.1:${server.address().port}`;
    const login = async (email) => {
      const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'ImageReviewPass123!' }) });
      assert.equal(response.status, 200);
      return cookieOf(response);
    };
    adminCookie = await login('admin@m7-image.local');
    collectorCookie = await login('collector@m7-image.local');
    const registered = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName: 'Citizen', email: 'citizen@m7-image.local', password: 'CitizenPass123!' }) });
    citizenCookie = cookieOf(registered);
  });

  after(() => {
    server?.close();
    closeDatabase?.();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const submit = async (bytes, consent = false) => {
    const form = new FormData();
    form.append('category', 'Plastic Waste');
    form.append('description', 'Waste image review test near the public path.');
    form.append('latitude', '11');
    form.append('longitude', '78');
    form.append('aiAnalysisConsent', String(consent));
    form.append('image', new Blob([bytes], { type: 'image/png' }), 'waste.png');
    const response = await fetch(`${base}/api/reports`, { method: 'POST', headers: { Cookie: citizenCookie }, body: form });
    assert.equal(response.status, 201);
    return (await response.json()).report.id;
  };

  it('hashes unique uploads, finds exact duplicate images, and keeps submission available without AI', async () => {
    const first = await submit(pngBytes);
    const other = await submit(Buffer.concat([pngBytes, Buffer.from('different bytes')]));
    const repeated = await submit(pngBytes);
    assert.notEqual(first, other);
    const info = await fetch(`${base}/api/reports/image-analysis-info`, { headers: { Cookie: citizenCookie } });
    assert.deepEqual(await info.json(), { providerAvailable: false, providerName: null });
    const reviewResponse = await fetch(`${base}/api/admin/reports/${repeated}/image-review`, { headers: { Cookie: adminCookie } });
    assert.equal(reviewResponse.status, 200);
    const review = (await reviewResponse.json()).imageReview;
    assert.equal(review.analysisStatus, 'unavailable');
    assert.equal(review.generationLikelihood, null);
    assert.deepEqual(review.duplicateMatches.map((item) => item.id).sort((a, b) => a - b), [first, repeated].filter((id) => id !== repeated));
    assert.equal(review.duplicateMatches.length, 1);
  });

  it('restricts review results, records an admin decision, and keeps notes private to staff', async () => {
    const reportId = await submit(pngBytes);
    assert.equal((await fetch(`${base}/api/admin/reports/${reportId}/image-review`, { headers: { Cookie: citizenCookie } })).status, 403);
    assert.equal((await fetch(`${base}/api/admin/reports/${reportId}/image-review`, { headers: { Cookie: collectorCookie } })).status, 403);
    const saved = await fetch(`${base}/api/admin/reports/${reportId}/image-review/complete`, { method: 'POST', headers: { Cookie: adminCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'follow_up', notes: 'Compare the original upload with the matching image.' }) });
    assert.equal(saved.status, 200);
    const review = (await (await fetch(`${base}/api/admin/reports/${reportId}/image-review`, { headers: { Cookie: adminCookie } })).json()).imageReview;
    assert.equal(review.reviewStatus, 'completed');
    assert.equal(review.decision, 'follow_up');
    assert.match(review.notes, /matching image/);
    const citizenReport = await fetch(`${base}/api/reports/${reportId}`, { headers: { Cookie: citizenCookie } });
    assert.equal(citizenReport.status, 200);
    assert.equal((await citizenReport.text()).includes('matching image'), false);
  });

  it('handles provider failure and timeout without fabricating a result', async () => {
    const { analyzeWithProvider } = await import('../src/services/imageAuthenticityProvider.js');
    await assert.rejects(() => analyzeWithProvider({ analyzeImage: async () => { throw new Error('private provider detail'); } }, '/tmp/image.png', 100), /private provider detail/);
    await assert.rejects(() => analyzeWithProvider({ analyzeImage: () => new Promise(() => {}) }, '/tmp/image.png', 5), (error) => error.message === 'IMAGE_ANALYSIS_TIMEOUT');
    await assert.rejects(() => analyzeWithProvider({ analyzeImage: async () => ({ generationLikelihood: 'unknown' }) }, '/tmp/image.png', 100), /invalid result/);
  });
});
