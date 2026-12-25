import { useCallback, useEffect, useState } from 'react';
import { Check, X, ShieldCheck, Clock3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Card from '../../components/ui/Card.jsx';
import { decideAdminAccountRequest, fetchAdminAccounts } from '../../services/api.js';

export default function AdminAccountsPage() {
  const { t } = useTranslation();
  const [data, setData] = useState({ requests: [], accounts: [] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const load = useCallback(async () => { try { setData(await fetchAdminAccounts()); setError(''); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id, decision) => { setBusy(id); setError(''); try { await decideAdminAccountRequest(id, decision); await load(); } catch (e) { setError(e.message); } finally { setBusy(null); } };
  const pending = data.requests.filter((request) => request.status === 'pending');
  return <section className="space-y-6">
    <div><p className="text-sm font-medium text-marudham-olive">{t('adminAccounts.eyebrow')}</p><h1 className="mt-1 font-display text-3xl font-semibold text-charcoal-900">{t('adminAccounts.title')}</h1><p className="mt-2 text-sm text-charcoal-500">{t('adminAccounts.subtitle')}</p></div>
    {error && <p role="alert" className="rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-[#8a4d30]">{error}</p>}
    <Card><h2 className="flex items-center gap-2 font-semibold text-charcoal-900"><Clock3 size={18} className="text-marudham-olive" />{t('adminAccounts.pending')} <span className="rounded-full bg-marudham-sage/30 px-2 py-0.5 text-xs">{pending.length}</span></h2>
      {pending.length === 0 ? <p className="mt-4 text-sm text-charcoal-500">{t('adminAccounts.empty')}</p> : <ul className="mt-4 divide-y divide-border-subtle">{pending.map((request) => <li key={request.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium text-charcoal-900">{request.fullName}</p><p className="text-sm text-charcoal-500">{request.email}</p><p className="mt-1 text-xs text-charcoal-400">{t('adminAccounts.requested')} {new Date(request.requestedAt).toLocaleString()}</p></div><div className="flex gap-2"><button disabled={busy === request.id} onClick={() => decide(request.id, 'approve')} className="inline-flex items-center gap-1.5 rounded-lg bg-marudham-forest px-3 py-2 text-sm font-medium text-white disabled:opacity-50"><Check size={16} />{t('adminAccounts.approve')}</button><button disabled={busy === request.id} onClick={() => decide(request.id, 'reject')} className="inline-flex items-center gap-1.5 rounded-lg border border-terracotta/40 px-3 py-2 text-sm font-medium text-[#8a4d30] disabled:opacity-50"><X size={16} />{t('adminAccounts.reject')}</button></div></li>)}</ul>}
    </Card>
    <Card><h2 className="flex items-center gap-2 font-semibold text-charcoal-900"><ShieldCheck size={18} className="text-marudham-olive" />{t('adminAccounts.accounts')}</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm"><thead><tr className="border-b border-border-subtle text-xs uppercase tracking-wide text-charcoal-400"><th className="pb-3 font-medium">{t('adminAuth.fullName')}</th><th className="pb-3 font-medium">{t('common.email')}</th><th className="pb-3 font-medium">{t('adminAccounts.status')}</th></tr></thead><tbody>{data.accounts.map((account) => <tr key={account.id} className="border-b border-border-subtle/70 last:border-0"><td className="py-3 font-medium text-charcoal-900">{account.fullName}</td><td className="py-3 text-charcoal-500">{account.email}</td><td className="py-3"><span className="rounded-full bg-marudham-sage/25 px-2.5 py-1 text-xs font-medium text-marudham-forest">{t(`adminAccounts.${account.status}`, account.status)}</span></td></tr>)}</tbody></table></div></Card>
  </section>;
}
