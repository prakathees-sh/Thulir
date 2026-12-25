import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aggregateOperationalAnalytics } from '../src/utils/operationalAnalytics.js';
import { operationsDayBounds, operationsWeekBounds } from '../src/utils/timePolicy.js';

describe('L7 operational analytics', () => {
  const base = { id: 1, category: 'Plastic Waste', district: 'Chennai', status: 'resolved', verification_status: 'verified', created_at: '2026-12-21T00:00:00Z', resolved_at: '2026-12-21T04:00:00Z', is_demo: 0 };
  it('separates report, collection, receipt and processing lifecycle totals without counting retries as reports', () => {
    const result = aggregateOperationalAnalytics({
      reports: [base],
      assignments: [{ id: 1, report_id: 1, is_active: 0, collection_started_at: '2026-12-21T01:00:00Z', collection_outcome: 'partial' }, { id: 2, report_id: 1, is_active: 1, collection_started_at: '2026-12-21T02:00:00Z', collection_outcome: 'complete' }],
      receipts: [{ id: 3, report_id: 1, status: 'received', received_at: '2026-12-21T03:00:00Z', actual_weight_kg: 4.2 }],
      processingEvents: [{ id: 4, receipt_id: 3, actual_weight_kg: 3.5, processed_at: '2026-12-21T04:00:00Z' }],
      filters: { fromDate: '2026-12-21', toDate: '2026-12-21' }, now: new Date('2026-12-22T00:00:00Z'),
    });
    assert.equal(result.summary.reportsSubmitted, 1);
    assert.equal(result.summary.collectionAttempts, 2);
    assert.equal(result.summary.partialCollectionAttempts, 1);
    assert.equal(result.summary.completeCollectionAttempts, 1);
    assert.equal(result.summary.facilityReceipts, 1);
    assert.equal(result.summary.receivedMeasuredKg, 4.2);
    assert.equal(result.summary.processedMeasuredKg, 3.5);
  });
  it('excludes demo and marked duplicate reports unless demo inclusion is explicit', () => {
    const duplicate = { ...base, id: 2 };
    const demo = { ...base, id: 3, is_demo: 1 };
    const result = aggregateOperationalAnalytics({ reports: [base, duplicate, demo], relationships: [{ report_id: 2, related_report_id: 1, relationship_type: 'duplicate', status: 'marked' }] });
    assert.equal(result.summary.reportsSubmitted, 1);
    assert.equal(result.summary.duplicateReportsExcluded, 1);
    const include = aggregateOperationalAnalytics({ reports: [base, demo], filters: { includeDemo: true } });
    assert.equal(include.summary.reportsSubmitted, 2);
  });
  it('filters by category and zone and leaves unmeasured facility weight unavailable', () => {
    const result = aggregateOperationalAnalytics({ reports: [base, { ...base, id: 2, category: 'Organic Waste', district: 'Madurai' }], receipts: [{ id: 1, report_id: 1, status: 'received', received_at: base.created_at, actual_weight_kg: null }] , filters: { category: 'Plastic Waste', zone: 'Chennai' } });
    assert.deepEqual(result.reportIds, [1]);
    assert.equal(result.summary.receivedMeasuredKg, null);
    assert.equal(result.impactBreakdown[0].receivedMeasuredKg, null);
  });
  it('uses Asia/Kolkata day and Monday week boundaries', () => {
    assert.equal(operationsDayBounds('2026-12-21T18:29:59Z').start, '2026-12-20T18:30:00.000Z');
    assert.equal(operationsDayBounds('2026-12-21T18:30:00Z').key, '2026-12-22');
    assert.equal(operationsWeekBounds('2026-12-20T18:29:59Z').key, '2026-12-14');
    assert.equal(operationsWeekBounds('2026-12-20T18:30:00Z').key, '2026-12-21');
  });
});
