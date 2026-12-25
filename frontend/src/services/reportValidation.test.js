import test from 'node:test';
import assert from 'node:assert/strict';
import { getConfirmedReport, validateReportFields } from './reportValidation.js';

const categories = [{ id: 'organic_accumulation' }, { id: 'illegal_dumping' }];

test('report validation retains category, description, weight, photo and location requirements', () => {
  const emptyErrors = validateReportFields({ issueCategory: '', description: '', estimatedWeightKg: '', imageFile: null, latitude: null, longitude: null }, categories);
  assert.deepEqual(Object.keys(emptyErrors).sort(), ['category', 'description', 'image', 'location']);
  assert.equal(validateReportFields({ issueCategory: 'organic_accumulation', description: 'At least ten characters', estimatedWeightKg: '0', imageFile: {}, latitude: 11.1, longitude: 77.1 }, categories).category, undefined);
  assert.equal(validateReportFields({ issueCategory: 'illegal_dumping', description: 'Long enough description', estimatedWeightKg: '-1', imageFile: {}, latitude: 11.1, longitude: 77.1 }, categories).estimatedWeight, 'reportForm.validation.estimatedWeight');
});

test('report success requires an API-confirmed report ID', () => {
  assert.equal(getConfirmedReport({ report: { id: 17, status: 'submitted' } }).id, 17);
  assert.equal(getConfirmedReport({ report: { status: 'submitted' } }), null);
  assert.equal(getConfirmedReport(null), null);
});
