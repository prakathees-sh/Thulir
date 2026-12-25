import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchAdminPendingRewardReviews, fetchAdminRewardHistory, reviewAdminRewardEvent } from '../../services/api.js';

export default function AdminRewardReviewsPage() {
  const { t } = useTranslation();
  const [pending, setPending] = useState([]);
  const [history, setHistory] = useState({ events: [], history: [] });
  const [notes, setNotes] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const load = useCallback(async (signal) => {
    try {
      const [reviewResult, historyResult] = await Promise.all([fetchAdminPendingRewardReviews(signal), fetchAdminRewardHistory(signal)]);
      setPending(reviewResult.events || []); setHistory(historyResult);
    } catch (err) { if (err.name !== 'AbortError') setError(err.message || t('rewards.loadError')); }
  }, [t]);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);
  const act = async (id, action) => {
    const note = String(notes[id] || '').trim();
    if (note.length < 10) { setError(t('rewards.reasonRequired')); return; }
    setBusy(id); setError('');
    try { await reviewAdminRewardEvent(id, action, note); await load(); }
    catch (err) { setError(err.message || t('rewards.actionFailed')); }
    finally { setBusy(null); }
  };
  const correct = async (id) => {
    const note = String(notes[`correction-${id}`] || '').trim();
    if (note.length < 10) { setError(t('rewards.reasonRequired')); return; }
    setBusy(id); setError('');
    try { await reviewAdminRewardEvent(id, 'correct', note); await load(); }
    catch (err) { setError(err.message || t('rewards.actionFailed')); }
    finally { setBusy(null); }
  };
  return <div className="space-y-6">
    <header><h2 className="font-display text-2xl font-bold text-charcoal-900">{t('rewards.adminTitle')}</h2><p className="mt-1 text-sm text-charcoal-500">{t('rewards.adminHint')}</p></header>
    {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <section className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="font-semibold">{t('rewards.pendingTitle')}</h3>{pending.length === 0 ? <p className="py-4 text-sm text-charcoal-500">{t('rewards.noPending')}</p> : pending.map((event) => <article key={event.id} className="border-b border-border-subtle py-4"><div className="flex flex-wrap justify-between gap-2 text-sm"><b>#{event.id} · {event.display_name}</b><span>{event.category} · {t('rewards.cameraEstimate')}</span></div><p className="mt-1 text-xs text-charcoal-500">{t('rewards.notConfirmed')}</p><label className="mt-3 block text-xs">{t('rewards.evidenceReason')}<textarea value={notes[event.id] || ''} onChange={(e) => setNotes({ ...notes, [event.id]: e.target.value })} minLength={10} className="mt-1 block min-h-20 w-full rounded border border-border-default p-2 text-sm" /></label><div className="mt-2 flex gap-2"><button disabled={busy === event.id || (notes[event.id] || '').trim().length < 10} onClick={() => act(event.id, 'confirm')} className="rounded bg-brand-700 px-3 py-2 text-sm text-white disabled:opacity-50">{t('rewards.confirm')}</button><button disabled={busy === event.id || (notes[event.id] || '').trim().length < 10} onClick={() => act(event.id, 'reject')} className="rounded border border-border-default px-3 py-2 text-sm disabled:opacity-50">{t('rewards.reject')}</button></div></article>)}</section>
    <section className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="font-semibold">{t('rewards.eventHistory')}</h3><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[40rem] text-left text-xs"><thead><tr className="border-b"><th className="p-2">{t('rewards.event')}</th><th className="p-2">{t('rewards.citizen')}</th><th className="p-2">{t('rewards.status')}</th><th className="p-2">{t('rewards.points')}</th><th className="p-2">{t('rewards.reason')}</th><th className="p-2">{t('rewards.correction')}</th></tr></thead><tbody>{(history.events || []).map((event) => <tr key={event.id} className="border-b"><td className="p-2">#{event.id}<br />{event.source}</td><td className="p-2">{event.display_name}</td><td className="p-2">{event.status}</td><td className="p-2">{event.points}</td><td className="p-2">{event.review_note || event.correction_reason || '—'}</td><td className="p-2">{event.status === 'confirmed' && <div className="flex min-w-64 gap-2"><input aria-label={t('rewards.correctionReason')} value={notes[`correction-${event.id}`] || ''} onChange={(e) => setNotes({ ...notes, [`correction-${event.id}`]: e.target.value })} className="min-w-0 flex-1 rounded border px-2 py-1"/><button disabled={busy === event.id || (notes[`correction-${event.id}`] || '').trim().length < 10} onClick={() => correct(event.id)} className="rounded border px-2 py-1 disabled:opacity-50">{t('rewards.correct')}</button></div>}</td></tr>)}</tbody></table></div><h4 className="mt-5 font-semibold">{t('rewards.correctionHistory')}</h4>{history.history?.length ? <ul className="mt-2 space-y-2 text-xs">{history.history.map((item) => <li key={item.id} className="border-t pt-2">#{item.event_id} · {item.previous_status} → {item.next_status} · {item.previous_points} → {item.next_points} points · {item.reason} · {new Date(item.created_at).toLocaleString()}</li>)}</ul> : <p className="mt-2 text-sm text-charcoal-500">{t('rewards.noCorrections')}</p>}</section>
  </div>;
}
