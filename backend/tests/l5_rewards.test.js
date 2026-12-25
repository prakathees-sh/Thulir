import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

describe('L5 reward integrity and leaderboard',()=>{
 let dir,server,base,db,closeDatabase,adminCookie,citizenCookie,adminId,citizenId,collectorId,facilityId;
 const cookieOf=r=>(r.headers.get('set-cookie')||'').split(';')[0];
 const req=(cookie,url,method='GET',body)=>fetch(`${base}${url}`,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const makeCollected=(event)=>{
   const now=new Date().toISOString();
   const reportId=Number(db.prepare("INSERT INTO waste_reports(citizen_id,category,description,latitude,longitude,image_path,status,collected_at) VALUES(?,'Plastic Waste',?,11,78,'proof.jpg','collected',?)").run(citizenId,event,now).lastInsertRowid);
   const assignmentId=Number(db.prepare("INSERT INTO report_assignments(report_id,collector_id,assigned_by,verification_code,verified_by_collector_at,is_active,collected_at) VALUES(?,?,?, ?,?,1,?)").run(reportId,collectorId,adminId,`L5-${event}`,now,now).lastInsertRowid);
   return {reportId,assignmentId};
 };
 before(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'thulir-l5-'));process.env.DB_PATH=path.join(dir,'test.db');process.env.UPLOADS_DIR=path.join(dir,'uploads');process.env.NODE_ENV='test';
  const mod=await import('../src/db/index.js');closeDatabase=mod.closeDatabase;db=mod.initializeDatabase();const {hashPassword}=await import('../src/utils/auth.js');const hash=hashPassword('L5-Rewards-123!');
  adminId=Number(db.prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES('Reward Admin','rewards-admin@test.local',?,'admin')").run(hash).lastInsertRowid);
  citizenId=Number(db.prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES('Private Name','reward-citizen@test.local',?,'citizen')").run(hash).lastInsertRowid);
  collectorId=Number(db.prepare("INSERT INTO users(full_name,email,password_hash,role) VALUES('Collector','reward-collector@test.local',?,'collector')").run(hash).lastInsertRowid);
  db.prepare("INSERT INTO reward_settings(user_id,display_name,leaderboard_opt_out) VALUES(?,'Fern',0)").run(citizenId);
  facilityId=Number(db.prepare("INSERT INTO facilities(name,type,address,latitude,longitude,accepted_materials,status,is_active,approval_status,public_dropoff,verification_status) VALUES('Reward Site','drop_off_point','Test address',11,78,'[\"Plastic Waste\"]','operational',1,'approved',1,'verified')").run().lastInsertRowid);
  const {default:app}=await import('../src/app.js');server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});base=`http://127.0.0.1:${server.address().port}`;
  const login=async(email)=>cookieOf(await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'L5-Rewards-123!'})}));adminCookie=await login('rewards-admin@test.local');citizenCookie=await login('reward-citizen@test.local');
 });
 after(()=>{server?.close();closeDatabase?.();if(dir)fs.rmSync(dir,{recursive:true,force:true})});
 it('creates one server-confirmed eligible event from facility receipt and blocks duplicate receipt',async()=>{
  const {reportId}=makeCollected('first');let response=await req(adminCookie,`/api/admin/reports/${reportId}/facility-receipt`,'POST',{facilityId,action:'receive'});assert.equal(response.status,201);assert.equal((await response.json()).reward.points,10);
  response=await req(citizenCookie,'/api/rewards/me');let data=await response.json();assert.equal(data.summary.confirmedEvents,1);assert.equal(data.summary.confirmedPoints,10);assert.equal(data.plant.stage,'sprout');assert.equal(data.achievements.find(x=>x.key==='first_step').unlocked,true);
  response=await req(adminCookie,`/api/admin/reports/${reportId}/facility-receipt`,'POST',{facilityId,action:'receive'});assert.equal(response.status,409);
 });
 it('keeps camera estimates pending and retries idempotent until manual review',async()=>{
  let response=await req(citizenCookie,'/api/rewards/estimates','POST',{eventId:'camera-attempt-0001',category:'Plastic'});assert.equal(response.status,201);assert.equal((await response.json()).event.points,0);
  response=await req(citizenCookie,'/api/rewards/estimates','POST',{eventId:'camera-attempt-0001',category:'Plastic'});assert.equal(response.status,200);assert.equal((await response.json()).duplicate,true);
  const pending=await (await req(adminCookie,'/api/admin/rewards/pending')).json();const event=pending.events.find(x=>x.client_event_id==='camera-attempt-0001');
  response=await req(adminCookie,`/api/admin/rewards/events/${event.id}/review`,'POST',{action:'confirm',note:'Matched with separately verified facility receipt evidence.'});assert.equal(response.status,200);assert.equal((await response.json()).points,10);
 });
 it('enforces daily caps, supports correction and leaderboard opt-out without exposing personal names',async()=>{
  await req(adminCookie,'/api/admin/rewards/config','PATCH',{config:{daily_confirmed_limit:2}});
  const {reportId}=makeCollected('over-limit');const response=await req(adminCookie,`/api/admin/reports/${reportId}/facility-receipt`,'POST',{facilityId,action:'receive'});assert.equal(response.status,201);assert.equal((await response.json()).reward.status,'pending');
  const data=await (await req(citizenCookie,'/api/rewards/me')).json();const pending=data.events.find(x=>x.report_id===reportId);assert.equal(pending.status,'pending');
  const correction=await req(adminCookie,`/api/admin/rewards/events/${data.events.find(x=>x.status==='confirmed').id}/review`,'POST',{action:'correct',note:'Receipt evidence was associated with the wrong event.'});assert.equal(correction.status,200);
  const audit=await (await req(adminCookie,'/api/admin/rewards/events')).json();assert(audit.history.some(item=>item.action==='corrected'&&item.reason==='Receipt evidence was associated with the wrong event.'));
  let board=await (await req(null,'/api/rewards/leaderboard')).json();assert(board.entries.every(x=>x.displayName==='Fern'));assert(board.entries.every(x=>!('email'in x)));
  await req(citizenCookie,'/api/rewards/settings','PATCH',{displayName:'Fern',leaderboardOptOut:true});board=await (await req(null,'/api/rewards/leaderboard?period=weekly')).json();assert.deepEqual(board.entries,[]);
 });
});
