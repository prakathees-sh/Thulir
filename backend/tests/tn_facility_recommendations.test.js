import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recommendNearbyFacilities } from '../src/controllers/organizationController.js';
import { findTNPCBZone } from '../src/utils/tnRegions.js';

const report = { category:'Plastic Waste', latitude:10.96, longitude:78.08, district:'Karur' };
const rows = [
  { id:1,name:'Across district suitable',address:'',latitude:10.962,longitude:78.081,accepted_materials:'["Plastic Waste"]',district:'Tiruchirappalli',is_active:1,approval_status:'approved',verification_status:'verified',public_dropoff:1,status:'operational' },
  { id:2,name:'Wrong material',latitude:10.961,longitude:78.081,accepted_materials:'["Electronic Waste"]',district:'Karur',is_active:1,approval_status:'approved',verification_status:'verified',public_dropoff:1,status:'operational' },
  { id:3,name:'Recycler without public access',latitude:10.961,longitude:78.081,accepted_materials:'["Plastic Waste"]',district:'Karur',is_active:1,approval_status:'approved',verification_status:'directory_listed',public_dropoff:0,status:'operational' },
  { id:4,name:'Inactive',latitude:10.961,longitude:78.081,accepted_materials:'["Plastic Waste"]',district:'Karur',is_active:0,approval_status:'approved',verification_status:'verified',public_dropoff:1,status:'operational' },
  { id:5,name:'Far compatible',latitude:12,longitude:80,accepted_materials:'["Plastic Waste"]',district:'Chennai',is_active:1,approval_status:'approved',verification_status:'verified',public_dropoff:1,status:'operational' },
];

describe('Tamil Nadu facility recommendations', () => {
  it('matches compatible verified public sites across district boundaries and sorts by distance', () => {
    const result = recommendNearbyFacilities(report, rows, 25);
    assert.deepEqual(result.map((item)=>item.id), [1]);
    assert.equal(result[0].district, 'Tiruchirappalli');
  });
  it('does not return directory-only, inactive, incompatible or outside-radius records', () => {
    assert.deepEqual(recommendNearbyFacilities(report, rows, 1).map((item)=>item.id), [1]);
  });
  it('expands radius to include further compatible sites without ignoring access checks', () => {
    const expanded = recommendNearbyFacilities(report, rows, 250);
    assert.deepEqual(expanded.map((item)=>item.id), [1,5]);
  });
  it('maps prioritized districts to recycler zones and returns an empty state for no compatible public site', () => {
    assert.equal(findTNPCBZone('Karur'), 'Tiruchirappalli');
    assert.equal(findTNPCBZone('Erode'), 'Salem');
    assert.equal(findTNPCBZone('Coimbatore'), 'Coimbatore');
    assert.deepEqual(recommendNearbyFacilities({ ...report, category:'Organic Waste' }, rows, 250), []);
  });
});
