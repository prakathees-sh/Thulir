import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('private media authorization', () => {
  let tmpDir, server, base, closeDatabase, outsiderCookie;
  const privateUrl = 'https://example.private.blob.vercel-storage.com/reports/private-test.jpg';
  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
  const post = (route, body, cookie) => fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thulir-private-media-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db');
    process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';
    const dbMod = await import('../src/db/index.js');
    closeDatabase = dbMod.closeDatabase;
    const db = dbMod.initializeDatabase();
    const { hashPassword } = await import('../src/utils/auth.js');
    const citizenId = Number(db.prepare(
      "INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,'citizen')"
    ).run('Media Owner', 'media-owner@test.local', hashPassword('MediaPassword123!')).lastInsertRowid);
    db.prepare(`INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path,photo_url)
      VALUES(?,?,?,?,?,?,?)`).run(citizenId, 'Plastic Waste', 'Private evidence test report.', 10.9, 78.1, privateUrl, privateUrl);
    const { default: app } = await import('../src/app.js');
    server = await new Promise((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
    base = `http://127.0.0.1:${server.address().port}`;
    const outsider = await post('/api/auth/register', {
      fullName: 'Different Citizen', email: 'different-citizen@test.local', password: 'MediaPassword123!',
    });
    outsiderCookie = cookieOf(outsider);
  });

  after(() => {
    server?.close();
    closeDatabase?.();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('requires a session before private evidence can be requested', async () => {
    const response = await fetch(`${base}/api/media?url=${encodeURIComponent(privateUrl)}`);
    assert.equal(response.status, 401);
  });

  it('does not reveal evidence belonging to another citizen', async () => {
    const response = await fetch(`${base}/api/media?url=${encodeURIComponent(privateUrl)}`, {
      headers: { Cookie: outsiderCookie },
    });
    assert.equal(response.status, 404);
  });
});
