import { getDatabase } from '../db/index.js';
import { execute, selectAll, selectOne, withTransaction } from '../db/query.js';
import { AppError } from '../middleware/errorHandler.js';
import { confirmedCountToday, getRewardConfig, normalizeRewardCategory } from '../services/rewards.js';
import { operationsDateKey, operationsDayBounds, operationsWeekBounds } from '../utils/timePolicy.js';

const ensureSettings = async (db, user) => {
  await execute(db, `INSERT OR IGNORE INTO reward_settings(user_id,display_name) VALUES(?,?)`, [user.id, `Green Citizen ${user.id}`]);
  return selectOne(db, 'SELECT display_name,leaderboard_opt_out FROM reward_settings WHERE user_id=?', [user.id]);
};
const getStage = (events, config) => {
  const thresholds=[0,config.sprout_events??1,config.young_plant_events??5,config.mature_plant_events??15,config.bloom_events??30];
  let index=0; for(let i=1;i<thresholds.length;i++)if(events>=thresholds[i])index=i;
  const next=index<4?thresholds[index+1]:null, previous=thresholds[index];
  return { index, stage:['seed','sprout','young_plant','mature_plant','bloom'][index], currentThreshold:previous, nextThreshold:next, progress:next===null?1:Math.min(1,(events-previous)/Math.max(1,next-previous)), eventsToNext:next===null?0:Math.max(0,next-events) };
};
const achievementList = (events, activeDays, config) => [
  { key:'first_step', unlocked:events>=1, progress:Math.min(events,1), threshold:1 },
  { key:'green_start', unlocked:events>=(config.green_start_events??5), progress:Math.min(events,config.green_start_events??5), threshold:config.green_start_events??5 },
  { key:'consistent_grower', unlocked:activeDays>=(config.consistent_days??3), progress:Math.min(activeDays,config.consistent_days??3), threshold:config.consistent_days??3 },
  { key:'bloom_keeper', unlocked:events>=(config.bloom_events??30), progress:Math.min(events,config.bloom_events??30), threshold:config.bloom_events??30 },
];
export const getMyRewards = async (req,res,next) => { try {
  const db=getDatabase(), settings=await ensureSettings(db,req.user), config=await getRewardConfig(db);
  const summary=await selectOne(db, `SELECT COUNT(*) confirmed_events,COALESCE(SUM(points),0) points FROM reward_events WHERE citizen_id=? AND status='confirmed'`, [req.user.id]);
  const pending=(await selectOne(db, `SELECT COUNT(*) n FROM reward_events WHERE citizen_id=? AND status='pending'`, [req.user.id])).n;
  const confirmations=await selectAll(db, `SELECT confirmed_at FROM reward_events WHERE citizen_id=? AND status='confirmed'`, [req.user.id]);
  const days=new Set(confirmations.map((event)=>operationsDateKey(event.confirmed_at)).filter(Boolean)).size;
  const events=await selectAll(db, `SELECT id,report_id,category,source,status,points,created_at,confirmed_at,review_note FROM reward_events WHERE citizen_id=? ORDER BY created_at DESC,id DESC LIMIT 100`, [req.user.id]);
  const confirmed=Number(summary.confirmed_events||0), activeDays=Number(days||0);
  res.json({ mode:'server_confirmed', displayName:settings.display_name, leaderboardOptOut:Boolean(settings.leaderboard_opt_out), summary:{confirmedEvents:confirmed,pendingRewards:Number(pending||0),confirmedPoints:Number(summary.points||0),activeDays}, plant:getStage(confirmed,config), achievements:achievementList(confirmed,activeDays,config), events, config:{dailyConfirmedLimit:config.daily_confirmed_limit??3,pointsPerEvent:config.points_per_event??10} });
} catch(e){next(e)} };
export const submitDisposalEstimate = async (req,res,next) => { try {
  const db=getDatabase(), clientEventId=String(req.body?.eventId||'').trim(), category=normalizeRewardCategory(req.body?.category);
  if(clientEventId.length<8||clientEventId.length>120||!category)throw new AppError('A valid event ID and eligible non-hazardous category are required.',400,'VALIDATION_ERROR');
  const existing=await selectOne(db, 'SELECT id,status,points FROM reward_events WHERE citizen_id=? AND client_event_id=?', [req.user.id,clientEventId]);
  if(existing)return res.status(200).json({event:{id:existing.id,status:existing.status,points:existing.points},duplicate:true});
  const config=await getRewardConfig(db),day=operationsDayBounds(new Date());
  const count=(await selectOne(db, "SELECT COUNT(*) n FROM reward_events WHERE citizen_id=? AND source='camera_estimate' AND created_at>=? AND created_at<?", [req.user.id,day.start,day.end])).n;
  if(Number(count)>=Math.max(1,config.daily_confirmed_limit??3))throw new AppError('Daily camera estimate review limit reached.',429,'DAILY_LIMIT');
  const inserted=await execute(db, `INSERT INTO reward_events(citizen_id,client_event_id,source,category,status,points,created_at) VALUES(?,?,'camera_estimate',?,'pending',0,?)`, [req.user.id,clientEventId,category,new Date().toISOString()]);
  res.status(201).json({event:{id:Number(inserted.lastInsertRowid),status:'pending',points:0,category},message:'Camera estimate saved for manual review. It is not a confirmed disposal.'});
} catch(e){next(e)} };
export const updateRewardSettings = async (req,res,next) => { try {
  const displayName=String(req.body?.displayName??'').trim(), optOut=req.body?.leaderboardOptOut;
  if(displayName.length<2||displayName.length>32)throw new AppError('Display name must be 2 to 32 characters.',400,'VALIDATION_ERROR');
  if(typeof optOut!=='boolean')throw new AppError('Leaderboard preference is required.',400,'VALIDATION_ERROR');
  const db=getDatabase(); await ensureSettings(db,req.user);
  await execute(db, 'UPDATE reward_settings SET display_name=?,leaderboard_opt_out=?,updated_at=? WHERE user_id=?', [displayName,optOut?1:0,new Date().toISOString(),req.user.id]);
  res.json({displayName,leaderboardOptOut:optOut});
} catch(e){next(e)} };
export const getLeaderboard = async (req,res,next) => { try {
  const period=req.query.period==='weekly'?'weekly':'all_time', db=getDatabase(); let since=null;
  let until=null;
  if(period==='weekly'){const week=operationsWeekBounds(new Date());since=week.start;until=week.end;}
  const where=since?` AND e.confirmed_at>=? AND e.confirmed_at<?`:'';
  const params=since?[since,until]:[];
  const rows=await selectAll(db, `SELECT s.display_name displayName,COALESCE(SUM(e.points),0) points,COUNT(e.id) confirmedEvents
    FROM reward_settings s JOIN users u ON u.id=s.user_id AND u.role='citizen' AND u.status='active'
    JOIN reward_events e ON e.citizen_id=u.id AND e.status='confirmed'${where}
    WHERE s.leaderboard_opt_out=0 GROUP BY s.user_id,s.display_name
    ORDER BY points DESC,confirmedEvents DESC,LOWER(s.display_name) ASC LIMIT 100`,params);
  let previous=null,rank=0;const entries=rows.map((row,index)=>{if(previous===null||row.points!==previous){rank=index+1;previous=row.points}return {...row,rank,points:Number(row.points),confirmedEvents:Number(row.confirmedEvents)}});
  res.json({period,entries});
} catch(e){next(e)} };
export const listPendingRewardReviews = async (_req,res,next) => { try {const rows=await selectAll(getDatabase(), `SELECT e.id,e.citizen_id,e.client_event_id,e.source,e.source_assignment_id,e.report_id,e.category,e.created_at,e.review_note,COALESCE(s.display_name,'Green Citizen '||e.citizen_id) display_name FROM reward_events e LEFT JOIN reward_settings s ON s.user_id=e.citizen_id WHERE e.status='pending' ORDER BY e.created_at ASC`);res.json({events:rows})}catch(e){next(e)} };
export const getAdminRewardHistory = async (req,res,next) => { try {
  const db=getDatabase(),limit=Math.min(500,Math.max(1,Number(req.query.limit)||200));
  const events=await selectAll(db, `SELECT e.id,e.citizen_id,e.client_event_id,e.source,e.source_assignment_id,e.report_id,e.category,e.status,e.points,e.review_note,e.correction_reason,e.created_at,e.confirmed_at,e.reviewed_at,COALESCE(s.display_name,'Green Citizen '||e.citizen_id) display_name FROM reward_events e LEFT JOIN reward_settings s ON s.user_id=e.citizen_id ORDER BY e.created_at DESC,e.id DESC LIMIT ?`,[limit]);
  const history=await selectAll(db, `SELECT h.id,h.event_id,h.action,h.previous_status,h.previous_points,h.next_status,h.next_points,h.reason,h.created_at,h.actor_id FROM reward_event_history h ORDER BY h.created_at DESC,h.id DESC LIMIT ?`,[limit]);
  res.json({events,history,limit});
}catch(e){next(e)} };
export const reviewRewardEvent = async (req,res,next) => { try {
  const id=Number.parseInt(req.params.id,10), action=req.body?.action, note=String(req.body?.note||'').trim(), db=getDatabase();
  if(!Number.isInteger(id)||id<1||!['confirm','reject','correct'].includes(action))throw new AppError('Invalid review action.',400,'VALIDATION_ERROR');
  const event=await selectOne(db,'SELECT * FROM reward_events WHERE id=?',[id]);if(!event)throw new AppError('Reward event not found.',404,'NOT_FOUND');
  if(action==='correct'){
    if(event.status!=='confirmed'||note.length<10)throw new AppError('A confirmed event and a correction reason of at least 10 characters are required.',409,'INVALID_TRANSITION');
    const now=new Date().toISOString();
    await withTransaction(db, async()=>{
      await execute(db,"INSERT INTO reward_event_history(event_id,actor_id,action,previous_status,previous_points,next_status,next_points,reason,created_at) VALUES(?,?,'corrected',?,?, 'corrected',0,?,?)",[id,req.user.id,event.status,event.points,note,now]);
      await execute(db,"UPDATE reward_events SET status='corrected',points=0,correction_reason=?,review_note=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status='confirmed'",[note,note,req.user.id,now,id]);
    });
    return res.json({eventId:id,status:'corrected'});
  }
  if(event.status!=='pending')throw new AppError('Only pending reward events can be reviewed.',409,'INVALID_TRANSITION');
  if(note.length<10)throw new AppError('Provide a review note describing the supporting evidence.',400,'VALIDATION_ERROR');
  if(action==='reject'){
    if(note.length<5)throw new AppError('Provide a rejection reason.',400,'VALIDATION_ERROR');
    const now=new Date().toISOString();
    await withTransaction(db, async()=>{
      await execute(db,"INSERT INTO reward_event_history(event_id,actor_id,action,previous_status,previous_points,next_status,next_points,reason,created_at) VALUES(?,?,'rejected',?,?, 'rejected',0,?,?)",[id,req.user.id,event.status,event.points,note,now]);
      await execute(db,"UPDATE reward_events SET status='rejected',review_note=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status='pending'",[note,req.user.id,now,id]);
    });
    return res.json({eventId:id,status:'rejected'});
  }
  const now=new Date(),config=await getRewardConfig(db);
  if(await confirmedCountToday(db,event.citizen_id,now)>=Math.max(0,config.daily_confirmed_limit??3))throw new AppError('Daily confirmed reward limit reached. This event remains pending.',409,'DAILY_LIMIT');
  const confirmedAt=now.toISOString(),points=Math.max(0,config.points_per_event??10);
  await withTransaction(db,async()=>{
    await execute(db,"INSERT INTO reward_event_history(event_id,actor_id,action,previous_status,previous_points,next_status,next_points,reason,created_at) VALUES(?,?,'confirmed',?,?, 'confirmed',?,?,?)",[id,req.user.id,event.status,event.points,points,note,confirmedAt]);
    await execute(db,"UPDATE reward_events SET status='confirmed',points=?,review_note=?,reviewed_by=?,reviewed_at=?,confirmed_at=? WHERE id=? AND status='pending'",[points,note,req.user.id,confirmedAt,confirmedAt,id]);
  });
  res.json({eventId:id,status:'confirmed',points});
} catch(e){next(e)} };
export const getRewardAdminConfig = async (_req,res,next)=>{try{res.json({config:await getRewardConfig(getDatabase())})}catch(e){next(e)}};
export const updateRewardAdminConfig = async (req,res,next)=>{try{
  const allowed=['points_per_event','daily_confirmed_limit','green_start_events','consistent_days','bloom_events','sprout_events','young_plant_events','mature_plant_events'], input=req.body?.config;
  if(!input||typeof input!=='object')throw new AppError('Configuration object required.',400,'VALIDATION_ERROR');
  const db=getDatabase(),now=new Date().toISOString();
  await withTransaction(db,async()=>{for(const key of allowed)if(input[key]!==undefined){const value=Number(input[key]);if(!Number.isInteger(value)||value<0||value>1000000)throw new AppError('Reward configuration values must be whole numbers from 0 to 1,000,000.',400,'VALIDATION_ERROR');await execute(db,'UPDATE reward_config SET value_int=?,updated_at=?,updated_by=? WHERE config_key=?',[value,now,req.user.id,key]);}});res.json({config:await getRewardConfig(db)});
}catch(e){next(e)}};
