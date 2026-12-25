import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createReportSubmissionId, discardReportDraft, parseManualCoordinates, readReportDraft, reportDraftKey, saveReportDraft } from './reportDrafts.js';

const memoryStorage = () => {
  const entries = new Map();
  return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) };
};

test('saves and restores report fields and selected location for one account', () => {
  const storage = memoryStorage();
  const draft = { issueCategory: 'illegal_dumping', category: 'Other', description: 'Waste beside the north gate', district: 'Karur', latitude: 10.9604, longitude: 78.0769, hasPhoto: true, submissionId: 'submission-123' };
  assert.equal(saveReportDraft(7, draft, storage), true);
  assert.deepEqual(readReportDraft(7, storage), { version: 1, category: 'Other', issueCategory: 'illegal_dumping', reportedSeverity: 'unassessed', estimatedWeightKg: '', description: draft.description, district: 'Karur', ward: '', latitude: 10.9604, longitude: 78.0769, aiAnalysisConsent: false, hasPhoto: true, submissionId: 'submission-123', updatedAt: readReportDraft(7, storage).updatedAt });
});

test('drafts are isolated between accounts and can be discarded', () => {
  const storage = memoryStorage();
  saveReportDraft(7, { description: 'Account seven private draft' }, storage);
  saveReportDraft(8, { description: 'Account eight private draft' }, storage);
  assert.equal(readReportDraft(7, storage).description, 'Account seven private draft');
  assert.equal(readReportDraft(8, storage).description, 'Account eight private draft');
  assert.equal(discardReportDraft(7, storage), true);
  assert.equal(readReportDraft(7, storage), null);
  assert.equal(readReportDraft(8, storage).description, 'Account eight private draft');
  assert.notEqual(reportDraftKey(7), reportDraftKey(8));
});

test('manual coordinates accept bounded map values and reject invalid input', () => {
  assert.deepEqual(parseManualCoordinates('10.9604123', '78.0769123'), { latitude: 10.960412, longitude: 78.076912 });
  assert.equal(parseManualCoordinates('', '78'), null);
  assert.equal(parseManualCoordinates('91', '78'), null);
});

test('submission id stays unique per draft and available for retries', () => {
  const storage = memoryStorage();
  const submissionId = createReportSubmissionId();
  saveReportDraft(7, { submissionId }, storage);
  assert.equal(readReportDraft(7, storage).submissionId, submissionId);
  assert.ok(submissionId.length >= 8);
});

test('report draft and submission messages exist in English, Tamil and Hindi', () => {
  const locales = ['en', 'ta', 'hi'].map((language) => JSON.parse(readFileSync(new URL(`../i18n/locales/${language}.json`, import.meta.url), 'utf8')));
  const required = ['draftTitle', 'loadingDraft', 'draftNotSubmitted', 'draftSavedAt', 'draftSaveFailed', 'saveDraft', 'discardDraft', 'photoReselect', 'failedState', 'retrySubmit'];
  for (const locale of locales) {
    for (const key of required) assert.ok(locale.reportForm[key], `missing reportForm.${key}`);
    for (const key of ['offline', 'validation', 'session', 'server', 'retry', 'noConfirmation']) assert.ok(locale.reportForm.errors[key], `missing reportForm.errors.${key}`);
  }
  const keys = (value, prefix = '') => Object.entries(value).flatMap(([key, nested]) => nested && typeof nested === 'object' ? keys(nested, `${prefix}${key}.`) : [`${prefix}${key}`]).sort();
  assert.deepEqual(keys(locales[1].reportForm), keys(locales[0].reportForm));
  assert.deepEqual(keys(locales[2].reportForm), keys(locales[0].reportForm));
  for (const section of ['locationPicker', 'dropzone']) {
    assert.deepEqual(keys(locales[1][section]), keys(locales[0][section]), `${section} Tamil keys`);
    assert.deepEqual(keys(locales[2][section]), keys(locales[0][section]), `${section} Hindi keys`);
  }
});
