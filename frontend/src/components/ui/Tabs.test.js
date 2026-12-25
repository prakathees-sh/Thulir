import test from 'node:test';
import assert from 'node:assert/strict';
import { nextTabIndex } from './tabsModel.js';

test('tabs support arrow navigation and wrapping', () => {
  assert.equal(nextTabIndex('ArrowRight', 1, 3), 2);
  assert.equal(nextTabIndex('ArrowRight', 2, 3), 0);
  assert.equal(nextTabIndex('ArrowLeft', 0, 3), 2);
});

test('tabs support Home and End and ignore unrelated keys', () => {
  assert.equal(nextTabIndex('Home', 2, 3), 0);
  assert.equal(nextTabIndex('End', 0, 3), 2);
  assert.equal(nextTabIndex('Escape', 0, 3), null);
});
