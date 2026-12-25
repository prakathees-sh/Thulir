import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FACILITY_NEUTRAL_COLOR, filterFacilitiesByMaterials, getFacilityCategory, getFacilityMarkerColor } from './facilityCategories.js';

describe('drop-off map waste categories', () => {
  it('maps accepted categories to the requested visual colors', () => {
    const expected = new Map([
      ['Organic Waste', '#15803d'],
      ['Paper and Cardboard', '#2563eb'],
      ['Plastic Waste', '#ca8a04'],
      ['Hazardous Waste', '#dc2626'],
      ['Electronic Waste', '#7e22ce'],
    ]);
    for (const [category, color] of expected) {
      assert.equal(getFacilityCategory(category)?.color, color);
      assert.equal(getFacilityMarkerColor([category]), color);
    }
  });

  it('uses a neutral marker for multiple or uncategorized accepted materials', () => {
    assert.equal(getFacilityMarkerColor(['Organic Waste', 'Plastic Waste']), FACILITY_NEUTRAL_COLOR);
    assert.equal(getFacilityMarkerColor(['Mixed Waste']), FACILITY_NEUTRAL_COLOR);
    assert.equal(getFacilityCategory('Battery Waste')?.value, 'Electronic Waste');
    assert.equal(getFacilityCategory('Used Oil')?.value, 'Hazardous Waste');
  });

  it('matches one or many selected categories against actual accepted materials', () => {
    const sites = [
      { id: 1, acceptedMaterials: ['Plastic Waste'] },
      { id: 2, acceptedMaterials: ['Organic Waste', 'Paper and Cardboard'] },
      { id: 3, acceptedMaterials: ['Used Oil'] },
    ];
    assert.deepEqual(filterFacilitiesByMaterials(sites, []).map((site) => site.id), [1, 2, 3]);
    assert.deepEqual(filterFacilitiesByMaterials(sites, ['Paper and Cardboard']).map((site) => site.id), [2]);
    assert.deepEqual(filterFacilitiesByMaterials(sites, ['Organic Waste', 'Plastic Waste']).map((site) => site.id), [1, 2]);
  });
});
