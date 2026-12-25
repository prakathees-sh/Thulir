const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginFields({ email, password }) {
  const errors = {};
  if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'auth.validation.emailInvalid';
  if (!password) errors.password = 'auth.validation.passwordRequired';
  return errors;
}

export function validateRegistrationFields({ fullName, email, password }) {
  const errors = {};
  if (fullName.trim().length < 2) errors.fullName = 'auth.validation.nameRequired';
  if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'auth.validation.emailInvalid';
  if (password.length < 8) errors.password = 'auth.validation.passwordMin';
  return errors;
}
