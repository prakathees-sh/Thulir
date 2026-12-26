import React from 'react';
import PlantArt from './PlantArt.jsx';
import { growthCopy } from './growthCopy.js';
import { getAchievements, getGrowth } from './gamification.js';

const keys=['first_step','green_start','consistent_grower','bloom_keeper'];
export function AchievementList({achievements=[],lang='en'}){
 const t=growthCopy[lang]||growthCopy.en;
 return <section className="achievement-list" aria-label={t.achievements}><div className="card-heading"><div><span className="section-kicker">{t.achievements}</span><h3>{t.achievements}</h3></div></div>{achievements.map(item=><article className={'achievement '+(item.unlocked?'unlocked':'locked')} key={item.key}><span className="achievement-mark" aria-hidden="true">{item.unlocked?'✳':'○'}</span><div><strong>{t[item.key]}</strong><p>{t[item.key+'Detail']}</p><small>{item.progress} / {item.threshold}</small></div><span className="achievement-state">{item.unlocked?'✓':'·'}</span></article>)}</section>
}
export function MyTree({progress,lang='en'}){
 const t=growthCopy[lang]||growthCopy.en,events=Number(progress.confirmedEvents??progress.verifiedDisposals??0),growth=progress.plant||getGrowth(events),achievements=progress.achievements||getAchievements(events,Number(progress.activeDays)||0),name=t.stageNames[growth.index];
 return <section className="page-panel growth-page"><div className="growth-page-head"><div><span className="section-kicker">{progress.mode==='server_confirmed'?t.serverConfirmed:t.local}</span><h2>{t.tree}</h2></div><span className="points-total">{Number(progress.confirmedPoints??progress.totalPoints??0)} <small>{t.points}</small></span></div>
  {progress.mode!=='server_confirmed'&&<p className="demo-progress-note">{t.demoNotice}</p>}
  <div className={'plant-card stage-'+growth.stage} aria-live="polite"><PlantArt stage={growth.stage} stageName={name}/><div className="stage-caption"><span className="stage-number">0{growth.index+1} / 05</span><h3>{name}</h3><p>{t.messages[growth.index]}</p></div></div>
  <div className="growth-progress-card"><div className="growth-progress-label"><strong>{t.progress}</strong><span>{growth.nextThreshold===null?t.max:`${growth.eventsToNext} ${t.next}`}</span></div><div className="growth-meter" role="progressbar" aria-valuenow={Math.round(growth.progress*100)} aria-valuemin="0" aria-valuemax="100"><i style={{width:(growth.progress*100)+'%'}}/></div><div className="stage-steps">{t.stageNames.map((stage,i)=><span className={i<=growth.index?'complete':''} key={stage}/>)}</div></div>
  <div className="growth-stats"><article><strong>{events}</strong><span>{t.verified}</span></article><article><strong>{Number(progress.pendingRewards??progress.pendingEvents?.length??0)}</strong><span>{t.pending}</span></article></div>
  <AchievementList achievements={achievements} lang={lang}/>
  {progress.events?.length>0&&<section className="category-breakdown"><span className="section-kicker">{t.recent}</span>{progress.events.slice(0,6).map(event=><div className="recent-item" key={event.id||event.eventId}><div className="tree-thumb">✳</div><div className="recent-copy"><strong>{event.category}</strong><span>{event.status==='confirmed'||event.status==='demo_confirmed'?`+${event.points||0} ${t.points}`:t.pending}</span></div><span className="recent-date">{event.status}</span></div>)}</section>}
 </section>;
}
export function Leaderboard({entries=[],lang='en',period='all_time',onPeriodChange=()=>{},connected=false,leaderboardOptOut=false,onOptChange=()=>{}}){
 const t=growthCopy[lang]||growthCopy.en;
 return <section className="page-panel local-board"><div className="board-hero"><div className="board-copy"><span className="section-kicker">{t.rank}</span><h2>{t.board}</h2><p>{connected?t.serverConfirmed:t.noShared}</p></div><div className="board-icon"><span className="local-board-leaf">✳</span></div></div>
  <div className="leader-controls"><div><button className={period==='weekly'?'selected':''} onClick={()=>onPeriodChange('weekly')}>{t.weekly}</button><button className={period==='all_time'?'selected':''} onClick={()=>onPeriodChange('all_time')}>{t.allTime}</button></div>{connected&&<label><input type="checkbox" checked={leaderboardOptOut} onChange={e=>onOptChange(e.target.checked)}/>{leaderboardOptOut?t.optIn:t.optOut}</label>}</div>
  {entries.length===0?<p className="leader-empty">{t.emptyBoard}</p>:<div className="leader-table local-leader-table"><div className="leader-head local-leader-head"><span>{t.position} / {t.name}</span><span>{t.points}</span><span>{t.plantStage}</span><span>{t.count}</span></div>{entries.map((row,i)=><article className="local-leader-row" key={row.displayName+'-'+i}><strong className="local-rank">{row.rank}</strong><span className="local-name">{row.displayName}</span><b>{row.points}</b><span className="local-stage">{row.stage||''}</span><span className="local-count">{row.confirmedEvents}</span></article>)}</div>}
  <p className="local-board-note">{connected?t.serverConfirmed:t.local}. {t.noShared}</p>
 </section>;
}
