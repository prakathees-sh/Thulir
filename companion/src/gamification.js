export const LOCAL_STORAGE_KEY='thulir-ar-demo-progress-v2';
export const LEGACY_STORAGE_KEY='thulir-ar-progress-v1';
export const POINTS_PER_DEMO_EVENT=10;
export const STAGE_KEYS=['seed','sprout','young_plant','mature_plant','bloom'];
export const EVENT_THRESHOLDS=[0,1,5,15,30];
export const CATEGORIES=['Plastic','Paper and cardboard','Metal','Glass','Organic waste'];
export const ACHIEVEMENT_CONFIG={greenStart:5,consistentDays:3,bloomEvents:30};
export const emptyLocalProgress=()=>({mode:'local_demo',pendingEvents:[],demoConfirmedEvents:[],seenEventIds:[],leaderboardOptOut:true});
export function readLocalProgress(storage){
  try{const target=storage??globalThis.localStorage,raw=target?.getItem(LOCAL_STORAGE_KEY);if(raw){const saved=JSON.parse(raw);return{...emptyLocalProgress(),...saved,pendingEvents:Array.isArray(saved.pendingEvents)?saved.pendingEvents:[],demoConfirmedEvents:Array.isArray(saved.demoConfirmedEvents)?saved.demoConfirmedEvents:[],seenEventIds:Array.isArray(saved.seenEventIds)?saved.seenEventIds:[]}}
    const legacy=target?.getItem(LEGACY_STORAGE_KEY);if(legacy){const old=JSON.parse(legacy);return{...emptyLocalProgress(),legacyDemoPoints:Number(old.totalPoints)||0,legacyDemoEvents:Number(old.verifiedDisposals)||0,legacyDemoHistory:Array.isArray(old.verifiedAttempts)?old.verifiedAttempts:[]}}
    return emptyLocalProgress();
  }catch{return emptyLocalProgress()}
}
export function persistLocalProgress(progress,storage){try{const target=storage??globalThis.localStorage;target?.setItem(LOCAL_STORAGE_KEY,JSON.stringify(progress));return Boolean(target)}catch{return false}}
export function addPendingEstimate(progress,event){
  if(!event?.eventId||progress.seenEventIds.includes(event.eventId))return{progress,added:false};
  const safeCategory=CATEGORIES.includes(event.category)?event.category:'Unknown';
  const item={eventId:event.eventId,category:safeCategory,status:'pending',estimatedAt:event.timestamp||new Date().toISOString(),source:event.source||'camera_estimate'};
  return{progress:{...progress,pendingEvents:[item,...progress.pendingEvents],seenEventIds:[...progress.seenEventIds,event.eventId]},added:true,event:item};
}
export function confirmLocalDemoEvent(progress,eventId,reviewNote=''){
  const event=progress.pendingEvents.find(item=>item.eventId===eventId);if(!event||event.category==='Unknown')return{progress,awarded:false,pointsEarned:0};
  if(progress.demoConfirmedEvents.some(item=>item.eventId===eventId))return{progress,awarded:false,pointsEarned:0};
  const confirmed={...event,status:'demo_confirmed',points:POINTS_PER_DEMO_EVENT,reviewNote,confirmedAt:new Date().toISOString()};
  return{progress:{...progress,pendingEvents:progress.pendingEvents.filter(item=>item.eventId!==eventId),demoConfirmedEvents:[confirmed,...progress.demoConfirmedEvents]},awarded:true,pointsEarned:POINTS_PER_DEMO_EVENT};
}
export function getGrowth(confirmedEvents,thresholds=EVENT_THRESHOLDS){const count=Math.max(0,Number(confirmedEvents)||0);let index=0;while(index<thresholds.length-1&&count>=thresholds[index+1])index++;const next=thresholds[index+1];return{index,stage:STAGE_KEYS[index],nextThreshold:next??null,currentThreshold:thresholds[index],progress:next===undefined?1:Math.min(1,(count-thresholds[index])/Math.max(1,next-thresholds[index])),eventsToNext:next===undefined?0:Math.max(0,next-count)}}
export function getAchievements(confirmedEvents,activeDays,thresholds=ACHIEVEMENT_CONFIG){return[
 {key:'first_step',unlocked:confirmedEvents>=1,progress:Math.min(confirmedEvents,1),threshold:1},
 {key:'green_start',unlocked:confirmedEvents>=thresholds.greenStart,progress:Math.min(confirmedEvents,thresholds.greenStart),threshold:thresholds.greenStart},
 {key:'consistent_grower',unlocked:activeDays>=thresholds.consistentDays,progress:Math.min(activeDays,thresholds.consistentDays),threshold:thresholds.consistentDays},
 {key:'bloom_keeper',unlocked:confirmedEvents>=thresholds.bloomEvents,progress:Math.min(confirmedEvents,thresholds.bloomEvents),threshold:thresholds.bloomEvents},
]}
export function sortLeaderboard(entries){const sorted=[...entries].sort((a,b)=>Number(b.points)-Number(a.points)||Number(b.confirmedEvents??b.verifiedDisposals)-Number(a.confirmedEvents??a.verifiedDisposals)||String(a.displayName).localeCompare(String(b.displayName),'en',{sensitivity:'base'}));let previous=null,rank=0;return sorted.map((entry,index)=>{const points=Number(entry.points)||0;if(previous===null||points!==previous){rank=index+1;previous=points}return{...entry,rank}})}
