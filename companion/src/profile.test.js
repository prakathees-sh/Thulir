import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_KEY, readProfile, saveDisplayName } from './profile.js';
function storage(initial = {}) { const data = new Map(Object.entries(initial)); return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), raw: k => data.get(k) }; }
test('display name save trims text and preserves account fields', () => { const s=storage({[PROFILE_KEY]:JSON.stringify({accountId:'abc',role:'citizen',points:8,progress:{a:1}})}); const result=saveDisplayName('  Mira  ',s); assert.equal(result.ok,true); assert.deepEqual(readProfile(s),{accountId:'abc',role:'citizen',points:8,progress:{a:1},displayName:'Mira'}); });
test('empty names are rejected without changing stored profile', () => { const s=storage({[PROFILE_KEY]:'{"displayName":"Mira"}'}); assert.equal(saveDisplayName('  ',s).ok,false); assert.equal(readProfile(s).displayName,'Mira'); });
test('saved name is readable after a fresh profile load', () => { const s=storage(); saveDisplayName('Kavi',s); assert.equal(readProfile(s).displayName,'Kavi'); });
