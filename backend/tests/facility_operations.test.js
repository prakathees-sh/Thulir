import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('L3 facility operations and receipts', () => {
  let temp, server, base, db, closeDatabase, adminCookie, adminId, citizenId, collectorId, facilityId, reportId;
  const cookieOf = (response) => (response.headers.get('set-cookie') || '').split(';')[0];
  const request = (url, method='GET', body) => fetch(`${base}${url}`, { method, headers: { Cookie: adminCookie, ...(body ? {'Content-Type':'application/json'} : {}) }, ...(body ? {body:JSON.stringify(body)} : {}) });
  before(async () => {
    temp=fs.mkdtempSync(path.join(os.tmpdir(),'thulir-l3-'));
    process.env.DB_PATH=path.join(temp,'test.db'); process.env.UPLOADS_DIR=path.join(temp,'uploads'); process.env.NODE_ENV='test';
    const dbMod=await import('../src/db/index.js'); closeDatabase=dbMod.closeDatabase; db=dbMod.initializeDatabase();
    const {hashPassword}=await import('../src/utils/auth.js'); const hash=hashPassword('FacilityPass123!');
    adminId=Number(db.prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES('L3 Admin','l3-admin@test.local',?,'admin')").run(hash).lastInsertRowid);
    citizenId=Number(db.prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES('L3 Citizen','l3-citizen@test.local',?,'citizen')").run(hash).lastInsertRowid);
    collectorId=Number(db.prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES('L3 Collector','l3-collector@test.local',?,'collector')").run(hash).lastInsertRowid);
    facilityId=Number(db.prepare("INSERT INTO facilities(name,type,address,latitude,longitude,accepted_materials,status,is_active,approval_status,public_dropoff,verification_status,capacity_kg) VALUES('L3 Test Facility','drop_off_point','Test address',11,78,?,'operational',1,'approved',1,'verified',100)").run(JSON.stringify(['Plastic Waste'])).lastInsertRowid);
    reportId=Number(db.prepare("INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path,status,collected_at) VALUES(?,'Plastic Waste','Collected test waste',11,78,'test.jpg','collected',?)").run(citizenId,new Date().toISOString()).lastInsertRowid);
    db.prepare("INSERT INTO report_assignments(report_id,collector_id,assigned_by,verification_code,verified_by_collector_at,is_active,collected_at) VALUES(?,?,?,'L3-QR',?,1,?)").run(reportId,collectorId,adminId,new Date().toISOString(),new Date().toISOString());
    const {default:app}=await import('../src/app.js'); server=app.listen(0,'127.0.0.1'); await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)}); base=`http://127.0.0.1:${server.address().port}`;
    const login=await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'l3-admin@test.local',password:'FacilityPass123!'})}); adminCookie=cookieOf(login);
  });
  after(()=>{server?.close();closeDatabase?.();if(temp)fs.rmSync(temp,{recursive:true,force:true});});
  it('shows closure, supports reopening, checks accepted category and inactive receipt prevention', async()=>{
    let response=await request(`/api/admin/facilities/${facilityId}`,'PATCH',{status:'closed',temporaryClosureReason:'Equipment repair',expectedReopeningAt:'2027-01-02'}); assert.equal(response.status,200);
    let publicFacilities=await (await fetch(`${base}/api/facilities`)).json(); assert.equal(publicFacilities.facilities[0].status,'closed'); assert.equal(publicFacilities.facilities[0].temporaryClosureReason,'Equipment repair');
    response=await request(`/api/admin/facilities/${facilityId}`,'PATCH',{status:'operational',temporaryClosureReason:null,expectedReopeningAt:null}); assert.equal(response.status,200);
    response=await request(`/api/admin/reports/${reportId}/facility-receipt`,'POST',{facilityId,action:'receive',actualWeightKg:12}); assert.equal(response.status,201);
    assert.equal((await response.json()).receipt.status,'received');
    response=await request(`/api/admin/reports/${reportId}/facility-receipt`,'POST',{facilityId,action:'receive',actualWeightKg:12}); assert.equal(response.status,409);
    const inactiveReport=Number(db.prepare("INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path,status,collected_at) VALUES(?,'Plastic Waste','Inactive facility check',11,78,'test.jpg','collected',?)").run(citizenId,new Date().toISOString()).lastInsertRowid);
    db.prepare("INSERT INTO report_assignments(report_id,collector_id,assigned_by,verification_code,verified_by_collector_at,is_active) VALUES(?,?,?,'L3-QR-3',?,1)").run(inactiveReport,collectorId,adminId,new Date().toISOString());
    response=await request(`/api/admin/facilities/${facilityId}`,'PATCH',{isActive:false}); assert.equal(response.status,200);
    response=await request(`/api/admin/reports/${inactiveReport}/facility-receipt`,'POST',{facilityId,action:'receive'}); assert.equal(response.status,409);
  });
  it('rejects mismatched waste and records rejection reasons', async()=>{
    const secondReport=Number(db.prepare("INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path,status,collected_at) VALUES(?,'Organic Waste','Organic waste',11,78,'test.jpg','collected',?)").run(citizenId,new Date().toISOString()).lastInsertRowid);
    db.prepare("INSERT INTO report_assignments(report_id,collector_id,assigned_by,verification_code,verified_by_collector_at,is_active) VALUES(?,?,?,'L3-QR-2',?,1)").run(secondReport,collectorId,adminId,new Date().toISOString());
    let response=await request(`/api/admin/reports/${secondReport}/facility-receipt`,'POST',{facilityId,action:'receive'}); assert.equal(response.status,409);
    response=await request(`/api/admin/reports/${secondReport}/facility-receipt`,'POST',{facilityId,action:'reject',reason:'Contaminated load'}); assert.equal(response.status,201); assert.equal((await response.json()).receipt.rejectionReason,'Contaminated load');
  });
  it('records measured processing separately and makes processing retries idempotent', async()=>{
    const activeFacility=Number(db.prepare("INSERT INTO facilities(name,type,address,latitude,longitude,accepted_materials,status,is_active,approval_status,public_dropoff,verification_status,capacity_kg) VALUES('L7 Processing Facility','drop_off_point','Test address',11,78,?,'operational',1,'approved',1,'verified',100)").run(JSON.stringify(['Plastic Waste'])).lastInsertRowid);
    const report=Number(db.prepare("INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path,status,collected_at) VALUES(?,'Plastic Waste','L7 processing test',11,78,'test.jpg','collected',?)").run(citizenId,new Date().toISOString()).lastInsertRowid);
    db.prepare("INSERT INTO report_assignments(report_id,collector_id,assigned_by,verification_code,verified_by_collector_at,is_active,collected_at) VALUES(?,?,?,'L7-QR',?,1,?)").run(report,collectorId,adminId,new Date().toISOString(),new Date().toISOString());
    const received=await request(`/api/admin/reports/${report}/facility-receipt`,'POST',{facilityId:activeFacility,action:'receive',actualWeightKg:12}); assert.equal(received.status,201);
    const receiptId=(await received.json()).receipt.id;
    let response=await request(`/api/admin/facility-receipts/${receiptId}/process`,'POST',{actualWeightKg:4.5,clientEventId:'l7-process-001'}); assert.equal(response.status,201);
    response=await request(`/api/admin/facility-receipts/${receiptId}/process`,'POST',{actualWeightKg:4.5,clientEventId:'l7-process-001'}); assert.equal(response.status,200); assert.equal((await response.json()).duplicate,true);
    response=await request('/api/admin/facility-processing'); const summary=await response.json(); assert.equal(response.status,200); assert.equal(summary.events.length,1); assert.equal(summary.events[0].actual_weight_kg,4.5);
    const analytics=await (await request('/api/admin/analytics')).json(); assert.equal(analytics.summary.facilityReceipts,2); assert.equal(analytics.summary.processedMeasuredKg,4.5);
  });
});
