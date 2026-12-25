import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import AuthExperience from '../components/auth/AuthExperience.jsx';
import { FieldLabel, Input } from '../components/ui/FormControls.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { registerCitizen } from '../services/api.js';
import { validateRegistrationFields } from '../services/authValidation.js';

export default function RegisterPage({ onSuccess, onGoToLogin, onBackHome }) {
  const { t } = useTranslation();
  const { addToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const validate = () => {
    const errors = validateRegistrationFields({ fullName, email, password });
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatusMessage(null);

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await registerCitizen({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });

      const msg = t('auth.signInSuccess', { name: data.user.fullName });
      setStatusMessage({ type: 'success', text: msg });
      addToast(msg, 'success');
      onSuccess(data.user);
    } catch (error) {
      const errMsg = error.message || t('auth.registerSubtitle');
      setStatusMessage({ type: 'error', text: errMsg });
      addToast(errMsg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthExperience>
      <Card padding="p-7 sm:p-9" className="auth-form-card animate-fade-up">
        <h1 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
          {t('auth.registerTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-charcoal-500">
          {t('auth.registerSubtitle')}
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5" aria-busy={isSubmitting}>
          {statusMessage && (
            <div
              role={statusMessage.type === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-4 py-3 text-sm ${
                statusMessage.type === 'error'
                  ? 'border-status-error/30 bg-status-error-bg text-status-error'
                  : 'border-status-success/30 bg-status-success-bg text-status-success'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          <div>
            <FieldLabel htmlFor="register-name">{t('auth.fullName')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></FieldLabel>
            <Input
              id="register-name"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.fullName)}
              aria-describedby={fieldErrors.fullName ? 'register-name-error' : undefined}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fieldErrors.fullName) setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
              }}
              placeholder={t('auth.fullNamePlaceholder')}
              className="mt-1.5"
            />
            {fieldErrors.fullName && (
              <p id="register-name-error" role="alert" className="mt-1.5 text-sm text-status-error">{t(fieldErrors.fullName)}</p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="register-email">{t('auth.emailLabel')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></FieldLabel>
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder={t('auth.emailPlaceholder')}
              className="mt-1.5"
            />
            {fieldErrors.email && (
              <p id="register-email-error" role="alert" className="mt-1.5 text-sm text-status-error">{t(fieldErrors.email)}</p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="register-password">{t('auth.passwordLabel')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></FieldLabel>
            <div className="auth-password-control mt-1.5">
              <Input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'register-password-error' : 'register-password-hint'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder={t('auth.passwordPlaceholder')}
                className="pr-14"
              />
              <button type="button" onClick={() => setShowPassword((shown) => !shown)} className="auth-password-toggle" aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')} aria-controls="register-password">
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {fieldErrors.password ? (
              <p id="register-password-error" role="alert" className="mt-1.5 text-sm text-status-error">{t(fieldErrors.password)}</p>
            ) : (
              <p id="register-password-hint" className="mt-1.5 text-sm text-charcoal-600">{t('auth.passwordHint')}</p>
            )}
          </div>

          <Button
            type="submit"
            variant="emerald"
            disabled={isSubmitting}
            className="w-full py-2.5"
          >
            {isSubmitting ? t('auth.registering') : t('auth.submitRegister')}
          </Button>
        </form>

        <div className="mt-7 space-y-2 border-t border-border-subtle pt-5 text-sm text-charcoal-500">
          <p>
            {t('auth.alreadyHaveAccount')}{' '}
            <button
              type="button"
              onClick={onGoToLogin}
              className="font-semibold text-emerald-700 underline decoration-mint-200 underline-offset-4 hover:text-forest-900"
            >
              {t('common.signIn')}
            </button>
          </p>
          <p>
            <button
              type="button"
              onClick={onBackHome}
              className="text-charcoal-500 hover:text-charcoal-900"
            >
              {t('auth.returnHome')}
            </button>
          </p>
        </div>
      </Card>
    </AuthExperience>
  );
}
