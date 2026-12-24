import assert from 'node:assert/strict';
import { describe,it } from 'node:test';
import { calculatePriority,getPriorityLevelForScore } from '../src/utils/priorityEngine.js';
import { findPotentialDuplicates } from '../src/utils/issueIntelligence.js';
import { computeHotspotClusters } from '../src/utils/analytics.js';

describe('M3 issue intelligence',()=>{
  it('uses the documented priority bands and returns explainable bounded scores',()=>{
    assert.equal(getPriorityLevelForScore(24),'low');assert.equal(getPriorityLevelForScore(25),'medium');assert.equal(getPriorityLevelForScore(49),'medium');assert.equal(getPriorityLevelForScore(50),'high');assert.equal(getPriorityLevelForScore(74),'high');assert.equal(getPriorityLevelForScore(75),'critical');
    const priority=calculatePriority({category:'Hazardous Waste',createdAt:'2025-01-01T00:00:00Z',severityLevel:'severe',nearbyUnresolvedCount:10,repeatedReportCount:4,nearSensitiveLocation:true,nearPublicLocation:true,now:new Date('2025-01-10T00:00:00Z')});
    assert.ok(priority.score>=0&&priority.score<=100);assert.ok(priority.factors.some(f=>f.key==='repeated_location'));assert.ok(priority.factors.some(f=>f.key==='public_location'));assert.ok(priority.factors.every(f=>typeof f.detail==='string'));
  });
  it('suggests only near, recent, same-category unresolved duplicates',()=>{
    const target={id:1,category:'Plastic Waste',status:'submitted',latitude:11,longitude:78,created_at:'2026-01-01T10:00:00Z'};
    const reports=[{...target,id:2,latitude:11.001,created_at:'2026-01-01T11:00:00Z'},{...target,id:3,category:'Organic Waste'},{...target,id:4,latitude:12},{...target,id:5,status:'resolved'}];
    const result=findPotentialDuplicates(target,reports);assert.deepEqual(result.map(x=>x.reportId),[2]);assert.ok(result[0].distanceKm>0);assert.match(result[0].reason,/Same waste category/);
  });
  it('clusters unresolved reports and excludes resolved reports',()=>{
    const reports=[{id:1,status:'submitted',category:'Plastic Waste',latitude:11,longitude:78,created_at:'2026-01-01T00:00:00Z'},{id:2,status:'assigned',category:'Plastic Waste',latitude:11.001,longitude:78,created_at:'2026-01-02T00:00:00Z'},{id:3,status:'resolved',category:'Organic Waste',latitude:11.0005,longitude:78,created_at:'2026-01-03T00:00:00Z'}];
    const clusters=computeHotspotClusters(reports,new Map(),{radiusKm:1,minReports:2});assert.equal(clusters.length,1);assert.equal(clusters[0].unresolvedCount,2);assert.equal(clusters[0].oldestUnresolvedAt,'2026-01-01T00:00:00Z');assert.equal(clusters[0].dominantCategory,'Plastic Waste');
  });
});
