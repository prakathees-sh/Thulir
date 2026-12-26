import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recommendForReport, distanceKm } from '../src/controllers/organizationController.js';

const organizations = [
  { id: 1, name: 'Boundary Municipality', type: 'municipality', latitude: 28.6, longitude: 77.2, service_area_name: 'Central', service_radius_km: 30, boundary_geojson: JSON.stringify({ type: 'Polygon', coordinates: [[[77,28],[78,28],[78,29],[77,29],[77,28]]] }), supported_categories: '[]', is_active: 1, availability: 'available', is_demo: 1, verification_status:'demo' },
  { id: 2, name: 'Near Office Outside Boundary', type: 'municipality', latitude: 28.6001, longitude: 77.2001, service_area_name: 'Other', service_radius_km: 30, boundary_geojson: JSON.stringify({ type: 'Polygon', coordinates: [[[78,28],[79,28],[79,29],[78,29],[78,28]]] }), supported_categories: '[]', is_active: 1, availability: 'available', is_demo: 1, verification_status:'demo' },
  { id: 3, name: 'Eligible NGO', type: 'ngo', latitude: 28.61, longitude: 77.21, service_area_name: 'Central', service_radius_km: 25, supported_categories: '["Plastic Waste"]', supported_activities: 'Recycling coordination', is_active: 1, availability: 'available', is_demo: 1, verification_status:'demo' },
  { id: 4, name: 'Wrong Category NGO', type: 'ngo', latitude: 28.60001, longitude: 77.20001, service_radius_km: 25, supported_categories: '["Organic Waste"]', is_active: 1, availability: 'available', is_demo: 1, verification_status:'demo' },
  { id: 5, name: 'Unavailable NGO', type: 'ngo', latitude: 28.60001, longitude: 77.20001, service_radius_km: 25, supported_categories: '["Plastic Waste"]', is_active: 1, availability: 'unavailable', is_demo: 1, verification_status:'demo' },
  { id: 6, name: 'District Municipality', type: 'municipality', latitude: 28.61, longitude: 77.21, service_districts:'["Karur"]', service_radius_km:25, supported_categories:'[]', is_active:1, availability:'available', verification_status:'verified' },
];
const db = { prepare: () => ({ all: () => organizations }) };
const report = { category: 'Plastic Waste', latitude: 28.61, longitude: 77.21 };

describe('organization recommendations', () => {
  it('prioritizes a containing jurisdiction over a closer municipal office', async () => {
    const result = await recommendForReport(db, report);
    assert.equal(result.municipality.id, 1);
    assert.equal(result.municipality.boundaryMatch, true);
    assert.equal(result.municipality.approximate, false);
  });

  it('filters NGOs by category, availability and service area, then sorts by distance', async () => {
    const result = await recommendForReport(db, report);
    assert.deepEqual(result.ngos.map((org) => org.id), [3]);
    assert.ok(result.ngos[0].distanceKm >= 0);
  });

  it('calculates zero distance for identical coordinates', () => {
    assert.equal(distanceKm({ latitude: 1, longitude: 2 }, { latitude: 1, longitude: 2 }), 0);
  });

  it('prioritizes an explicit district jurisdiction over a closer distance-only match', async () => {
    const result = await recommendForReport(db, { ...report, district:'Karur', latitude:35, longitude:35 }, 25);
    assert.equal(result.municipality.id, 6);
    assert.equal(result.municipality.districtMatch, true);
  });
});
