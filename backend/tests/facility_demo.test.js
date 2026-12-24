import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('Tamil Nadu drop-off demo mode', () => {
  let tmpDir;
  let server;
  let base;
  let closeDatabase;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thulir-facility-demo-'));
    process.env.DB_PATH = path.join(tmpDir, 'test.db');
    process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';
    const dbModule = await import('../src/db/index.js');
    closeDatabase = dbModule.closeDatabase;
    const db = dbModule.initializeDatabase();
    db.prepare(`INSERT INTO facilities (name,type,address,latitude,longitude,accepted_materials,status,state,district,city,facility_type,public_dropoff,verification_status,approval_status,is_active)
      VALUES ('Verified Karur Recycling Point','drop_off_point','Verified test location',10.962,78.081,'["Plastic Waste"]','operational','Tamil Nadu','Karur','Karur','drop_off_point',1,'verified','approved',1)`).run();
    await import('../src/db/seedDropoffDemo.js');
    const { default: app } = await import('../src/app.js');
    server = await new Promise((resolve, reject) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
      listening.on('error', reject);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server?.close();
    closeDatabase?.();
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('keeps normal public results verified and shows 38 demo districts only when requested', async () => {
    const normal = await (await fetch(`${base}/api/facilities`)).json();
    assert.deepEqual(normal.facilities.map((site) => site.name), ['Verified Karur Recycling Point']);

    const demo = await (await fetch(`${base}/api/facilities?demo=true`)).json();
    const districtDemos = demo.facilities.filter((site) => site.isDemo && site.state === 'Tamil Nadu');
    assert.equal(districtDemos.length, 38);
    assert(districtDemos.every((site) => site.verificationStatus === 'unverified' && !site.publicDropoff));
    const karur = districtDemos.find((site) => site.district === 'Karur');
    assert(karur);
    assert.equal(karur.name, 'Demo drop-off site — Karur');
    assert(Number.isFinite(karur.latitude) && Number.isFinite(karur.longitude));
    assert(demo.facilities.some((site) => site.name === 'Verified Karur Recycling Point'));
  });

  it('filters district, search and material results consistently in demo mode', async () => {
    const districtData = await (await fetch(`${base}/api/facilities?demo=true&district=Karur`)).json();
    assert.equal(districtData.facilities.length, 2);
    assert(districtData.facilities.every((site) => site.district === 'Karur'));

    const searchData = await (await fetch(`${base}/api/facilities?demo=true&district=Karur&search=demo%20drop-off`)).json();
    assert.equal(searchData.facilities.length, 1);
    assert.equal(searchData.facilities[0].isDemo, true);

    const materialData = await (await fetch(`${base}/api/facilities?demo=true&material=Organic%20Waste`)).json();
    assert(materialData.facilities.length > 0);
    assert(materialData.facilities.every((site) => site.acceptedMaterials.includes('Organic Waste')));
  });
});
