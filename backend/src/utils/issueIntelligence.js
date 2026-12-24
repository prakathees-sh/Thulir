import { UNRESOLVED_STATUSES, haversineKm } from './priorityEngine.js';

export const DUPLICATE_CONFIG = Object.freeze({ radiusKm:0.25, timeWindowHours:72 });

export const findPotentialDuplicates = (target, reports, { radiusKm=DUPLICATE_CONFIG.radiusKm, timeWindowHours=DUPLICATE_CONFIG.timeWindowHours }={}) => {
  const start=new Date(target.created_at).getTime();
  if(!Number.isFinite(start)||!Number.isFinite(Number(target.latitude))||!Number.isFinite(Number(target.longitude))) return [];
  return reports.filter((candidate)=>candidate.id!==target.id&&UNRESOLVED_STATUSES.has(candidate.status)&&candidate.category===target.category&&Number.isFinite(Number(candidate.latitude))&&Number.isFinite(Number(candidate.longitude))&&Number.isFinite(new Date(candidate.created_at).getTime())&&Math.abs(new Date(candidate.created_at).getTime()-start)<=timeWindowHours*3600000).map((candidate)=>({reportId:candidate.id,distanceKm:haversineKm(Number(target.latitude),Number(target.longitude),Number(candidate.latitude),Number(candidate.longitude)),createdAt:candidate.created_at,category:candidate.category,reason:`Same waste category within ${timeWindowHours} hours and ${radiusKm} km.`})).filter((candidate)=>candidate.distanceKm<=radiusKm).sort((a,b)=>a.distanceKm-b.distanceKm||a.reportId-b.reportId);
};
