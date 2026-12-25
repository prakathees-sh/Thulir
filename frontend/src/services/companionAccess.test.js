import test from 'node:test';
import assert from 'node:assert/strict';
import { addCompanionReturnTarget, resolveCompanionUrl } from './companionAccess.js';

const location = { origin: 'https://thulir.example', protocol: 'https:', hostname: 'thulir.example' };

test('only configured same-origin production companions can launch', () => {
  assert.equal(resolveCompanionUrl('', location), null);
  assert.equal(resolveCompanionUrl('https://thulir.example/companion/', location), 'https://thulir.example/companion/');
  assert.equal(resolveCompanionUrl('https://other.example/', location), null);
});

test('local companion may use another port on the same host and scheme', () => {
  const local = { origin: 'http://127.0.0.1:5173', protocol: 'http:', hostname: '127.0.0.1' };
  assert.equal(resolveCompanionUrl('http://127.0.0.1:5174/', local, true), 'http://127.0.0.1:5174/');
  assert.equal(resolveCompanionUrl('http://localhost:5174/', local, true), null);
  assert.equal(resolveCompanionUrl('https://127.0.0.1:5174/', local, true), null);
});

test('companion launch preserves a safe explicit Thulir return route', () => {
  const target = addCompanionReturnTarget('http://127.0.0.1:5174/', 'http://127.0.0.1:5173/#/rewards');
  assert.equal(new URL(target).searchParams.get('returnTo'), 'http://127.0.0.1:5173/#/rewards');
  assert.equal(addCompanionReturnTarget('not a url', 'x'), '');
});
