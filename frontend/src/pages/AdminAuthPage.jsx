import { useState } from 'react';
import { Eye, EyeOff, Leaf, ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { loginAdmin, requestAdminAccount } from '../services/api.js';

export default function AdminAuthPage({ onSuccess, onBackHome }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (mode === 'signin') {
        const result = await loginAdmin({ email: form.email, password: form.password });
        onSuccess(result.user);
      } else {
        if (form.password !== form.confirmPassword) throw new Error(t('adminAuth.passwordMismatch'));
        const result = await requestAdminAccount(form);
        setNotice(result.message || t('adminAuth.pending'));
        setMode('signin'); setForm((current) => ({ ...current, password: '', confirmPassword: '' }));
      }
    } catch (failure) { setError(failure.message || t('adminAuth.error')); }
    finally { setBusy(false); }
  };
  const fieldClass = 'mt-1.5 w-full rounded-xl border border-black/10 bg-white/75 px-4 py-3 text-sm text-marudham-charcoal outline-none transition focus:border-marudham-olive focus:ring-2 focus:ring-marudham-olive/20 dark:bg-[#20251d] dark:text-[#F4F1E8]';
  return <main className="min-h-[calc(100vh-4rem)] bg-[var(--marudham-bg)] px-5 py-12 text-marudham-charcoal sm:px-8">
    <section className="mx-auto max-w-md">
      <button type="button" onClick={onBackHome} className="mb-7 inline-flex items-center gap-2 rounded-lg py-2 text-sm text-marudham-forest hover:text-marudham-olive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marudham-olive"><ArrowLeft size={16} />{t('adminAuth.backHome')}</button>
      <div className="auth-form-card rounded-3xl border border-marudham-forest/10 bg-white/70 p-6 shadow-sm backdrop-blur-sm dark:bg-[#292e27] sm:p-8">
        <div className="mb-6 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-marudham-sage/35 text-marudham-forest"><Leaf size={21} /></span><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-marudham-olive">Thulir</p><h1 className="font-display text-2xl font-semibold">{t('adminAuth.title')}</h1></div></div>
        <div className="mb-6 grid grid-cols-2 rounded-xl bg-marudham-sage/20 p-1" role="tablist">
          {[['signin', 'adminAuth.signIn'], ['register', 'adminAuth.create']].map(([id, key]) => <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => { setMode(id); setError(''); setNotice(''); }} className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${mode === id ? 'bg-white text-marudham-forest shadow-sm dark:bg-[#20251d]' : 'text-marudham-charcoal/70'}`}>{t(key)}</button>)}
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-[#8a4d30]">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-xl bg-marudham-sage/25 px-4 py-3 text-sm text-marudham-forest">{notice}</p>}
        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && <label className="block text-sm font-medium">{t('adminAuth.fullName')}<input required minLength="2" autoComplete="name" className={fieldClass} value={form.fullName} onChange={set('fullName')} /></label>}
          <label className="block text-sm font-medium">{t('common.email')}<input required type="email" autoComplete="email" className={fieldClass} value={form.email} onChange={set('email')} /></label>
          <label className="block text-sm font-medium">{t('common.password')}<span className="relative mt-1.5 block"><input required minLength="8" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className={`${fieldClass} pr-12`} value={form.password} onChange={set('password')} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? t('adminAuth.hidePassword') : t('adminAuth.showPassword')} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-marudham-olive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marudham-olive">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
          {mode === 'register' && <label className="block text-sm font-medium">{t('adminAuth.confirmPassword')}<input required minLength="8" type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={fieldClass} value={form.confirmPassword} onChange={set('confirmPassword')} /></label>}
          <button disabled={busy} className="w-full rounded-xl bg-marudham-forest px-5 py-3 text-sm font-semibold text-[#F4F1E8] transition hover:bg-marudham-olive active:scale-[.99] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marudham-olive focus-visible:ring-offset-2">{busy ? t('common.loading') : t(mode === 'signin' ? 'adminAuth.signIn' : 'adminAuth.submit')}</button>
        </form>
        {mode === 'register' && <p className="mt-4 text-xs leading-5 text-marudham-charcoal/65">{t('adminAuth.approvalNotice')}</p>}
      </div>
    </section>
  </main>;
}
