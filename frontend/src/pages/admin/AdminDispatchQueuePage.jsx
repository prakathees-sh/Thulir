import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock3, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getPriorityBadgeClasses } from '../../config/navigation.js';
import { fetchAdminDispatchQueue } from '../../services/api.js';

const FILTERS = ['all', 'unassigned', 'pending_acceptance', 'declined', 'in_progress', 'awaiting_verification', 'overdue', 'resolved'];

export default function AdminDispatchQueuePage({ onOpenReport }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (signal) => {
    setLoading(true);
    try {
      const data = await fetchAdminDispatchQueue(filter === 'all' ? '' : filter, signal);
      setRows(data.queue || []); setError('');
    } catch (e) { if (e.name !== 'AbortError') setError(e.message); }
    finally { setLoading(false); }
  }, [filter]);
  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);
  const priorityName = { critical: t('priority.critical', 'Critical'), high: t('priority.high', 'High'), medium: t('priority.medium', 'Medium'), low: t('priority.low', 'Low') };
  return <section className="space-y-5">
    <header><h2 className="font-display text-2xl font-bold text-charcoal-900">{t('dispatch.title', 'Priority dispatch queue')}</h2><p className="mt-1 text-sm text-charcoal-500">{t('dispatch.subtitle', 'Reports are ranked by effective priority, then by age. Dispatch decisions remain with administrators.')}</p></header>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="flex flex-wrap gap-2">{FILTERS.map((x) => <button key={x} onClick={() => setFilter(x)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === x ? 'bg-forest-900 text-white' : 'border border-border-default text-charcoal-700'}`}>{t(`dispatch.filter.${x}`, x.replaceAll('_', ' '))}</button>)}</div>
    <div className="overflow-x-auto rounded-lg border border-border-subtle bg-white"><table className="min-w-full text-left text-sm"><thead className="bg-surface-muted text-xs text-charcoal-600"><tr>{['dispatch.report', 'dispatch.issue', 'dispatch.zone', 'dispatch.priority', 'dispatch.submitted', 'dispatch.assigned', 'dispatch.acceptance', 'dispatch.status', 'workforce.dueDate'].map((k) => <th key={k} className="px-3 py-3">{t(k, k.split('.').at(-1))}</th>)}<th /></tr></thead><tbody className="divide-y divide-border-subtle">{rows.map((r) => <tr key={r.id}>
      <td className="px-3 py-3 font-semibold">#{r.id}</td><td className="px-3 py-3">{t(`issueCategories.${r.issueCategory}`, r.category)}</td><td className="px-3 py-3">{r.zone || '—'}</td><td className="px-3 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${getPriorityBadgeClasses(r.priority)}`}>{priorityName[r.priority] || r.priority}</span></td>
      <td className="whitespace-nowrap px-3 py-3 text-xs"><Clock3 className="mr-1 inline h-3.5 w-3.5" />{new Date(r.submittedAt).toLocaleString()}</td><td className="px-3 py-3">{r.teamName ? <>{r.organizationName}<p className="text-xs text-charcoal-500">{r.teamName}</p></> : '—'}</td><td className="px-3 py-3">{r.acceptanceStatus || t('dispatch.unassigned', 'Unassigned')}{r.declineReason && <p className="max-w-48 text-xs text-charcoal-500">{r.declineReason}</p>}</td><td className="px-3 py-3">{t(`reportStatus.${r.status}`, r.status.replaceAll('_', ' '))}</td>
      <td className={`whitespace-nowrap px-3 py-3 text-xs ${r.overdue ? 'font-semibold text-red-700' : 'text-charcoal-600'}`}>{r.dueAt ? <>{r.overdue && <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />}{new Date(r.dueAt).toLocaleString()}</> : '—'}{r.overdue && <span className="ml-1">{t('workforce.overdue', 'Overdue')}</span>}</td><td className="px-3 py-3"><button onClick={() => onOpenReport(r.id)} className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-brand-700 underline">{t('dispatch.open', 'Open')}<ExternalLink size={13} /></button></td>
    </tr>)}</tbody></table>{loading && <p className="p-4 text-sm text-charcoal-500">{t('common.loading', 'Loading…')}</p>}{!loading && !rows.length && <p className="p-5 text-sm text-charcoal-500">{t('dispatch.empty', 'No reports match this queue view.')}</p>}</div>
  </section>;
}
