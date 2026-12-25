import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLoginFields, validateRegistrationFields } from './authValidation.js';

test('login validation retains valid email and required password rules', () => {
  assert.deepEqual(validateLoginFields({ email: 'person@example.org', password: 'secret' }), {});
  assert.deepEqual(validateLoginFields({ email: 'bad-email', password: '' }), {
    email: 'auth.validation.emailInvalid',
    password: 'auth.validation.passwordRequired',
  });
});

test('citizen registration validation retains name, email and eight character password rules', () => {
  assert.deepEqual(validateRegistrationFields({ fullName: 'A', email: 'x', password: '1234567' }), {
    fullName: 'auth.validation.nameRequired',
    email: 'auth.validation.emailInvalid',
    password: 'auth.validation.passwordMin',
  });
  assert.deepEqual(validateRegistrationFields({ fullName: 'Asha Rao', email: 'asha@example.org', password: '12345678' }), {});
});
