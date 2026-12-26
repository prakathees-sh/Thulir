import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import AuthExperience from '../components/auth/AuthExperience.jsx';
import { FieldLabel, Input } from '../components/ui/FormControls.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { loginUser } from '../services/api.js';
import { validateLoginFields } from '../services/authValidation.js';

const DEMO_PASSWORD = 'ThulirDemo123';
const DEMO_USERS = {
  'citizen@demo.thulir': { id: 'demo-citizen', email: 'citizen@demo.thulir', fullName: 'Ananya Kumar', role: 'citizen', isDemo: true },
  'admin@demo.thulir': { id: 'demo-admin', email: 'admin@demo.thulir', fullName: 'Thulir Demo Admin', role: 'admin', isDemo: true },
};

export default function LoginPage({ onSuccess, onGoToRegister, onBackHome }) {
  const { t } = useTranslation();
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const validate = () => {
    const errors = validateLoginFields({ email, password });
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
      const demoUser = DEMO_USERS[email.trim().toLowerCase()];
      if (demoUser && password === DEMO_PASSWORD) {
        window.localStorage.setItem('thulir-demo-session', JSON.stringify(demoUser));
        const msg = t('auth.signInSuccess', { name: demoUser.fullName });
        setStatusMessage({ type: 'success', text: msg });
        addToast(msg, 'success');
        onSuccess(demoUser);
        return;
      }
      if (email.trim().toLowerCase().endsWith('@demo.thulir')) {
        throw new Error('The demo email or password is not valid. Use the credentials shown for the demo account.');
      }

      const data = await loginUser({
        email: email.trim(),
        password,
      });

      const msg = t('auth.signInSuccess', { name: data.user.fullName });
      setStatusMessage({ type: 'success', text: msg });
      addToast(msg, 'success');
      onSuccess(data.user);
    } catch (error) {
      const errMsg = error.message || t('auth.loginSubtitle');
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
          {t('auth.loginTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-charcoal-500">
          {t('auth.loginSubtitle')}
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
            <FieldLabel htmlFor="login-email">{t('auth.emailLabel')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></FieldLabel>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder={t('auth.emailPlaceholder')}
              className="mt-1.5"
            />
            {fieldErrors.email && (
              <p id="login-email-error" role="alert" className="mt-1.5 text-sm text-status-error">{t(fieldErrors.email)}</p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="login-password">{t('auth.passwordLabel')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></FieldLabel>
            <div className="auth-password-control mt-1.5">
              <Input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder={t('auth.passwordPlaceholder')}
                className="pr-14"
              />
              <button type="button" onClick={() => setShowPassword((shown) => !shown)} className="auth-password-toggle" aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')} aria-controls="login-password">
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p id="login-password-error" role="alert" className="mt-1.5 text-sm text-status-error">{t(fieldErrors.password)}</p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            className="w-full py-2.5"
          >
            {isSubmitting ? t('auth.signingIn') : t('auth.loginTitle')}
          </Button>
        </form>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
          <p className="font-semibold">Demo Mode credentials</p>
          <p className="mt-1">Citizen: <span className="font-mono">citizen@demo.thulir</span></p>
          <p>Admin: <span className="font-mono">admin@demo.thulir</span></p>
          <p className="mt-1">Password for both: <span className="font-mono">ThulirDemo123</span></p>
        </div>

        <div className="mt-7 space-y-2 border-t border-border-subtle pt-5 text-sm text-charcoal-500">
          <p>
            {t('auth.newResident')}{' '}
            <button
              type="button"
              onClick={onGoToRegister}
              className="font-semibold text-emerald-700 underline decoration-mint-200 underline-offset-4 hover:text-forest-900"
            >
              {t('auth.registerTitle')}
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
