import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareClassifierInput } from './classifierInput.js';

test('classifier input consistently uses supported string URLs', () => {
  assert.equal(prepareClassifierInput({url:'blob:https://local/camera-capture'}), 'blob:https://local/camera-capture');
  assert.equal(prepareClassifierInput({url:'blob:https://local/uploaded-jpeg'}), 'blob:https://local/uploaded-jpeg');
  assert.equal(prepareClassifierInput({url:'blob:https://local/uploaded-png'}), 'blob:https://local/uploaded-png');
  assert.equal(prepareClassifierInput({url:'/demo-waste/plastic-bottle.svg'}), '/demo-waste/plastic-bottle.svg');
});
test('classifier input rejects a React image element or arbitrary object', () => {
  assert.throws(() => prepareClassifierInput({url:{current:{tagName:'IMG'}}}), /Choose or capture an image/);
  assert.throws(() => prepareClassifierInput({url:''}), /Choose or capture an image/);
});
