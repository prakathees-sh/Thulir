import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Circle, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import {
  PRIORITY_LEVEL_OPTIONS,
  formatPriorityLabel,
  getPriorityBadgeClasses,
  getPriorityMarkerColor,
} from '../../config/navigation.js';
import { fetchAdminAnalytics, fetchAdminFacilityProcessing, recordAdminFacilityProcessing } from '../../services/api.js';

const DEFAULT_CENTER = [28.6139, 77.209];

function FitHotspots({ clusters }) {
  const map = useMap();

  useEffect(() => {
    if (!clusters || clusters.length === 0) return;
    if (clusters.length === 1) {
      map.setView([clusters[0].latitude, clusters[0].longitude], 13);
      return;
    }
    const bounds = L.latLngBounds(clusters.map((c) => [c.latitude, c.longitude]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }, [map, clusters]);

  return null;
}

function FacilityProcessingPanel() {
  const { t } = useTranslation();
  const [receipts, setReceipts] = useState([]);
  const [weights, setWeights] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const retryIds = useRef(new Map());
  const refresh = useCallback(async (signal) => {
    try { const data = await fetchAdminFacilityProcessing(signal); setReceipts(data.receipts || []); }
    catch (err) { if (err.name !== 'AbortError') setError(err.message || t('analytics.loadError')); }
  }, [t]);
  useEffect(() => { const controller = new AbortController(); refresh(controller.signal); return () => controller.abort(); }, [refresh]);
  const submit = async (receiptId) => {
    const actualWeightKg = Number(weights[receiptId]);
    if (!Number.isFinite(actualWeightKg) || actualWeightKg <= 0) { setError(t('analytics.measuredWeightRequired')); return; }
    if (!retryIds.current.has(receiptId)) retryIds.current.set(receiptId, crypto.randomUUID());
    setBusy(receiptId); setError('');
    try { await recordAdminFacilityProcessing(receiptId, actualWeightKg, retryIds.current.get(receiptId)); retryIds.current.delete(receiptId); setWeights({ ...weights, [receiptId]: '' }); await refresh(); }
    catch (err) { setError(err.message || t('analytics.processingFailed')); }
    finally { setBusy(null); }
  };
  return <section className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold text-charcoal-900">{t('analytics.processingQueue')}</h3><p className="mt-1 text-xs text-charcoal-500">{t('analytics.processingMeasuredOnly')}</p>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-3 space-y-3">{receipts.map((receipt) => <div key={receipt.receipt_id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-subtle p-3 text-xs"><div><b>#{receipt.report_id} · {receipt.facility_name}</b><p className="mt-1 text-charcoal-500">{t(`categories.${receipt.category}`, receipt.category)} · {t('analytics.receivedWeight')}: {receipt.received_weight_kg ?? t('analytics.notAvailable')} kg · {t('analytics.processedWeight')}: {Number(receipt.processed_weight_kg || 0)} kg</p>{receipt.received_weight_kg == null && <p className="mt-1">{t('analytics.receivedWeightUnknown')}</p>}</div><div className="flex items-center gap-2"><label>{t('analytics.measuredProcessedKg')}<input aria-label={t('analytics.measuredProcessedKg')} inputMode="decimal" type="number" min="0.001" step="0.001" value={weights[receipt.receipt_id] || ''} onChange={(e) => setWeights({ ...weights, [receipt.receipt_id]: e.target.value })} className="ml-2 w-28 rounded border border-border-default px-2 py-2"/></label><button type="button" disabled={busy === receipt.receipt_id} onClick={() => submit(receipt.receipt_id)} className="min-h-10 rounded bg-brand-700 px-3 text-white disabled:opacity-50">{t('analytics.recordProcessing')}</button></div></div>)}{receipts.length === 0 && <p className="py-4 text-center text-xs text-charcoal-500">{t('analytics.noPendingProcessing')}</p>}</div></section>;
}

export default function AdminAnalyticsPage({ onOpenReport }) {
  const { t } = useTranslation();
  const [granularity, setGranularity] = useState('daily');
  const [filters,setFilters]=useState({district:'',category:'',fromDate:'',toDate:'',includeDemo:'',radiusKm:'1',minReports:'2'});
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const formatHours = (hours) => {
    if (hours === null || hours === undefined) return '—';
    if (hours < 1) return t('common.unitMin', { value: Math.round(hours * 60) });
    return t('common.unitHour', { value: hours });
  };

  const formatMinutes = (minutes) => {
    if (minutes === null || minutes === undefined) return '—';
    if (minutes >= 60) return t('common.unitHour', { value: (minutes / 60).toFixed(1) });
    return t('common.unitMin', { value: minutes });
  };

  const loadAnalytics = useCallback(
    async (signal) => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await fetchAdminAnalytics(granularity, signal, filters);
        setData(result);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || t('analytics.loadError'));
      } finally {
        setIsLoading(false);
      }
    },
    [granularity, filters, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics]);

  if (isLoading && !data) {
    return (
      <div className="py-16 text-center text-sm text-charcoal-500">
        {t('analytics.loading')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => loadAnalytics()}
          className="mt-3 font-medium underline underline-offset-4"
        >
          {t('common.tryAgain')}
        </button>
      </div>
    );
  }

  const summary = data?.summary || {
    totalReports: 0,
    pendingReports: 0,
    assignedReports: 0,
    collectedReports: 0,
    resolvedReports: 0,
    resolutionRate: 0,
    avgResolutionTimeHours: null,
  };
  const categories = (data?.categoryDistribution || []).map((item) => ({
    ...item,
    displayCategory: t(`categories.${item.category}`, item.category),
  }));
  const priorities = (data?.priorityDistribution || []).map((item) => ({
    ...item,
    displayLabel: t(`priority.${item.level}`, item.label),
  }));
  const trendPoints = data?.trends?.points || [];
  const hotspotClusters = data?.hotspots?.clusters || [];
  const intelligence=data?.issueIntelligence||{};
  const hotspotRadiusKm = data?.hotspots?.radiusKm || 1.0;
  const collectorPerformance = data?.collectorPerformance || [];
  const operational = data?.operational || data || {};
  const lifecycleMetrics = [
    [t('analytics.reportsSubmitted','Reports submitted'), summary.reportsSubmitted ?? 0],
    [t('analytics.awaitingAssignment','Awaiting assignment'), summary.awaitingAssignment ?? 0],
    [t('analytics.collectionAttempts','Collection attempts'), summary.collectionAttempts ?? 0],
    [t('analytics.completeAttempts','Complete attempts'), summary.completeCollectionAttempts ?? 0],
    [t('analytics.partialAttempts','Partial attempts'), summary.partialCollectionAttempts ?? 0],
    [t('analytics.facilityReceipts','Facility receipts'), summary.facilityReceipts ?? 0],
    [t('analytics.processingEvents','Processing events'), summary.facilityProcessingEvents ?? 0],
    [t('analytics.reopened','Reopened reports'), summary.reopenedReports ?? 0],
    [t('analytics.overdue','Overdue reports'), summary.overdueReports ?? 0],
    [t('analytics.completionRate','Collection completion rate'), summary.collectionCompletionRate == null ? t('analytics.notAvailable','Not available') : `${summary.collectionCompletionRate}%`],
    [t('analytics.averageResolution','Average resolution time'), formatMinutes(summary.averageResolutionMinutes)],
    [t('analytics.receivedMeasured','Received measured kg'), summary.receivedMeasuredKg ?? t('analytics.notAvailable','Not available')],
    [t('analytics.processedMeasured','Processed measured kg'), summary.processedMeasuredKg ?? t('analytics.notAvailable','Not available')],
  ];

  const kpiCards = [
    { label: t('analytics.totalReports'), value: summary.totalReports, icon: ClipboardList },
    { label: t('analytics.pendingReview'), value: summary.pendingReports, icon: Clock },
    { label: t('analytics.assigned'), value: summary.assignedReports, icon: Truck },
    { label: t('analytics.collected'), value: summary.collectedReports, icon: TrendingUp },
    { label: t('analytics.resolved'), value: summary.resolvedReports, icon: CheckCircle2 },
    { label: t('analytics.resolutionRate'), value: `${summary.resolutionRate}%`, icon: CheckCircle2 },
    {
      label: t('analytics.avgResolutionTime'),
      value: formatHours(summary.avgResolutionTimeHours),
      icon: Clock,
    },
    {label:t('intelligence.unresolved','Unresolved'),value:summary.unresolvedReports??0,icon:ClipboardList},
    {label:t('intelligence.critical','Critical'),value:summary.criticalPriorityReports??0,icon:Flame},
    {label:t('intelligence.high','High priority'),value:summary.highPriorityReports??0,icon:TrendingUp},
    {label:t('intelligence.duplicates','Potential duplicates'),value:intelligence.potentialDuplicatePairs??0,icon:Users},
    {label:t('intelligence.activeHotspots','Active hotspots'),value:intelligence.activeHotspots??hotspotClusters.length,icon:Flame},
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-border-subtle pb-5">
        <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
          {t('analytics.title')}
        </h2>
        <p className="mt-1 text-sm text-charcoal-500">
          {t('analytics.subtitle')}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-lg border border-border-subtle bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-charcoal-500">{card.label}</p>
                <Icon className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-charcoal-900">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border-subtle bg-white p-4"><label className="text-xs">{t('analytics.zone','Zone')}<select aria-label={t('analytics.zone','Zone')} value={filters.district} onChange={e=>setFilters({...filters,district:e.target.value})} className="mt-1 block rounded border border-border-default px-3 py-2 text-sm"><option value="">{t('intelligence.allDistricts','All zones')}</option>{(data?.filterOptions?.zones||[]).map(item=><option key={item} value={item}>{item}</option>)}</select></label><label className="text-xs">{t('analytics.category','Waste category')}<select aria-label={t('analytics.category','Waste category')} value={filters.category} onChange={e=>setFilters({...filters,category:e.target.value})} className="mt-1 block rounded border border-border-default px-3 py-2 text-sm"><option value="">{t('analytics.allCategories','All categories')}</option>{(data?.filterOptions?.categories||[]).map(item=><option key={item} value={item}>{t(`categories.${item}`,item)}</option>)}</select></label><label className="text-xs">{t('intelligence.from','From')}<input aria-label={t('intelligence.from','From')} type="date" value={filters.fromDate} onChange={e=>setFilters({...filters,fromDate:e.target.value})} className="mt-1 block rounded border border-border-default px-3 py-2 text-sm"/></label><label className="text-xs">{t('intelligence.to','To')}<input aria-label={t('intelligence.to','To')} type="date" value={filters.toDate} onChange={e=>setFilters({...filters,toDate:e.target.value})} className="mt-1 block rounded border border-border-default px-3 py-2 text-sm"/></label><label className="flex min-h-10 items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(filters.includeDemo)} onChange={e=>setFilters({...filters,includeDemo:e.target.checked?'true':''})}/>{t('analytics.includeDemo','Include demo records')}</label><label className="text-xs">{t('intelligence.clusterRadius','Cluster radius')}<select value={filters.radiusKm} onChange={e=>setFilters({...filters,radiusKm:e.target.value})} className="mt-1 block rounded border border-border-default px-3 py-2 text-sm">{['0.5','1','2','5','10'].map(v=><option value={v} key={v}>{v} km</option>)}</select></label><label className="text-xs">{t('intelligence.minimumReports','Minimum reports')}<select value={filters.minReports} onChange={e=>setFilters({...filters,minReports:e.target.value})} className="mt-1 block rounded border border-border-default px-3 py-2 text-sm">{[2,3,4,5].map(v=><option key={v} value={v}>{v}</option>)}</select></label><button type="button" onClick={()=>setFilters({district:'',category:'',fromDate:'',toDate:'',includeDemo:'',radiusKm:'1',minReports:'2'})} className="rounded border border-border-default px-3 py-2 text-xs">{t('intelligence.clearFilters','Clear filters')}</button></div>

      <section aria-label={t('analytics.operationalBreakdown','Operational breakdown')} className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold text-charcoal-900">{t('analytics.operationalBreakdown','Operational breakdown')}</h3><p className="mt-1 text-xs text-charcoal-500">{t('analytics.timePolicy','Dates use Asia/Kolkata local calendar days. Demo data is excluded unless selected.')}</p><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{lifecycleMetrics.map(([label,value])=><div key={label} className="rounded border border-border-subtle p-3"><p className="text-xs text-charcoal-500">{label}</p><p className="mt-1 text-lg font-semibold text-charcoal-900">{value}</p></div>)}</div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[36rem] text-left text-xs"><caption className="mb-2 text-left font-semibold">{t('analytics.impactByCategoryZone','Impact by category and zone')}</caption><thead><tr className="border-b"><th className="p-2">{t('analytics.zone','Zone')}</th><th className="p-2">{t('analytics.category','Category')}</th><th className="p-2">{t('analytics.reportsSubmitted','Reports')}</th><th className="p-2">{t('analytics.estimatedKg','Estimated kg')}</th><th className="p-2">{t('analytics.receivedMeasured','Received measured kg')}</th><th className="p-2">{t('analytics.processedMeasured','Processed measured kg')}</th></tr></thead><tbody>{(operational.impactBreakdown||[]).map((row,i)=><tr key={`${row.zone}-${row.category}-${i}`} className="border-b border-border-subtle"><td className="p-2">{row.zone}</td><td className="p-2">{t(`categories.${row.category}`,row.category)}</td><td className="p-2">{row.reports}</td><td className="p-2">{row.estimatedWeightKg == null ? t('analytics.notAvailable','Not available') : `${row.estimatedWeightKg} (${t('analytics.sourceCitizenEstimate','citizen estimate')})`}</td><td className="p-2">{row.receivedMeasuredKg ?? t('analytics.notAvailable','Not available')}</td><td className="p-2">{row.processedMeasuredKg ?? t('analytics.notAvailable','Not available')}</td></tr>)}</tbody></table>{!operational.impactBreakdown?.length&&<p className="py-4 text-center text-xs text-charcoal-500">{t('analytics.noImpactData','No impact records match these filters.')}</p>}</div></section>
      <FacilityProcessingPanel />

      <section className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold text-charcoal-900">{t('intelligence.recentHigh','Recent high-priority reports')}</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{(intelligence.recentHighPriorityReports||[]).map(item=><button type="button" key={item.id} onClick={()=>onOpenReport?.(item.id)} className="rounded border border-border-subtle p-3 text-left text-xs hover:border-brand-600"><b>#{item.id} · {t(`categories.${item.category}`,item.category)}</b><span className="float-right font-semibold">{item.priority.score}/100 · {t(`priority.${item.priority.level}`,item.priority.level)}</span><p className="mt-1 text-charcoal-500">{item.district||t('intelligence.unknownDistrict','District unknown')} · {t(`status.${item.status}`,item.status)}</p></button>)}</div>{!intelligence.recentHighPriorityReports?.length&&<p className="mt-2 text-xs text-charcoal-500">{t('intelligence.noHigh','No active high-priority reports match these filters.')}</p>}</section>

      {/* Reporting Trends */}
      <section className="rounded-lg border border-border-subtle bg-white p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('analytics.trendsTitle')}
            </h3>
            <p className="text-xs text-charcoal-500">
              {granularity === 'weekly'
                ? t('analytics.trendsSubtitleWeek')
                : t('analytics.trendsSubtitleDay')}
            </p>
          </div>
          <div className="inline-flex rounded-md border border-border-default bg-surface-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                granularity === 'daily'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              {t('analytics.daily')}
            </button>
            <button
              type="button"
              onClick={() => setGranularity('weekly')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                granularity === 'weekly'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              {t('analytics.weekly')}
            </button>
          </div>
        </div>

        {trendPoints.length === 0 ? (
          <p className="py-12 text-center text-sm text-charcoal-500">
            {t('analytics.noTrendData')}
          </p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendPoints} margin={{ top: 5, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e8e6" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5c6660' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5c6660' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="count"
                  name={t('analytics.submittedSeries')}
                  stroke="#123c2d"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="resolvedCount"
                  name={t('analytics.resolvedSeries')}
                  stroke="#287a50"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Category & Priority Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Waste Category Distribution */}
        <section className="rounded-lg border border-border-subtle bg-white p-5">
          <h3 className="text-sm font-semibold text-charcoal-900">
            {t('analytics.categoryDistributionTitle')}
          </h3>
          <p className="mb-4 text-xs text-charcoal-500">
            {t('analytics.categoryDistributionSubtitle')}
          </p>

          {categories.length === 0 ? (
            <p className="py-12 text-center text-sm text-charcoal-500">
              {t('analytics.noCategoryData')}
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categories} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e8e6" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5c6660' }} />
                  <YAxis
                    type="category"
                    dataKey="displayCategory"
                    width={120}
                    tick={{ fontSize: 11, fill: '#3d4641' }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name={t('analytics.reportsSeries')}
                    fill="#287a50"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Priority Distribution */}
        <section className="rounded-lg border border-border-subtle bg-white p-5">
          <h3 className="text-sm font-semibold text-charcoal-900">
            {t('analytics.priorityDistributionTitle')}
          </h3>
          <p className="mb-4 text-xs text-charcoal-500">
            {t('analytics.priorityDistributionSubtitle')}
          </p>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorities} margin={{ top: 4, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e8e6" />
                <XAxis dataKey="displayLabel" tick={{ fontSize: 12, fill: '#3d4641' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5c6660' }} />
                <Tooltip />
                <Bar
                  dataKey="count"
                  name={t('analytics.reportsSeries')}
                  radius={[4, 4, 0, 0]}
                >
                  {priorities.map((entry) => (
                    <Cell key={entry.level} fill={getPriorityMarkerColor(entry.level)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-border-subtle pt-3 text-[11px] text-charcoal-600">
            {PRIORITY_LEVEL_OPTIONS.map((opt) => (
              <span
                key={opt.value}
                className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${getPriorityBadgeClasses(
                  opt.value
                )}`}
              >
                {t(`priority.${opt.value}`, opt.label)}: {opt.range}
              </span>
            ))}
          </div>
        </section>
      </div>

      <section className="grid gap-4 lg:grid-cols-3"><div className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold">{t('intelligence.byCategory','Reports by waste category')}</h3><ul className="mt-3 space-y-2">{categories.map(item=><li key={item.category} className="flex justify-between text-xs"><span>{item.displayCategory}</span><b>{item.count}</b></li>)}</ul></div><div className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold">{t('intelligence.byDistrict','Reports by district')}</h3><ul className="mt-3 space-y-2">{(intelligence.districtDistribution||[]).map(item=><li key={item.district} className="flex justify-between text-xs"><span>{item.district}</span><b>{item.count}</b></li>)}</ul></div><div className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold">{t('intelligence.byStatus','Reports by status')}</h3><ul className="mt-3 space-y-2">{(intelligence.statusDistribution||[]).map(item=><li key={item.status} className="flex justify-between text-xs"><span>{t(`status.${item.status}`,item.status)}</span><b>{item.count}</b></li>)}</ul></div></section>

      {/* Waste Hotspot Map */}
      <section className="rounded-lg border border-border-subtle bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-orange-600" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('analytics.hotspotsTitle')}
              </h3>
              <p className="text-xs text-charcoal-500">
                {t('analytics.hotspotsSubtitle', { radius: hotspotRadiusKm })}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-charcoal-600">
            {t('analytics.hotspotsDetected', { count: hotspotClusters.length })}
          </span>
        </div>

        <div className="leaflet-map-frame overflow-hidden rounded-lg border border-border-default bg-surface-muted">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={12}
            scrollWheelZoom={false}
            className="h-80 w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitHotspots clusters={hotspotClusters} />
            {hotspotClusters.map((cluster) => {
              const translatedCategories = cluster.categories
                .map((cat) => t(`categories.${cat}`, cat))
                .join(', ');
              return (
                <Circle
                  key={cluster.id}
                  center={[cluster.latitude, cluster.longitude]}
                  radius={Math.min(1200, 350 + cluster.reportCount * 120)}
                  pathOptions={{
                    color: getPriorityMarkerColor(cluster.priorityLevel),
                    fillColor: getPriorityMarkerColor(cluster.priorityLevel),
                    fillOpacity: 0.25,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="space-y-1 text-xs text-charcoal-900">
                      <p className="font-semibold">
                        {t('analytics.hotspotPopupTitle', { count: cluster.reportCount })}
                      </p>
                      <p>
                        {t('analytics.hotspotPriority', {
                          label: t(
                            `priority.${cluster.priorityLevel}`,
                            formatPriorityLabel(cluster.priorityLevel)
                          ),
                          score: cluster.priorityScore,
                        })}
                      </p>
                      <p className="text-charcoal-600">
                        {t('analytics.hotspotCategories', { categories: translatedCategories })}
                      </p>
                      <p>{t('intelligence.oldest','Oldest unresolved')}: {cluster.oldestUnresolvedAt?new Date(cluster.oldestUnresolvedAt).toLocaleString():'—'}</p>
                      <p>{t('intelligence.dominant','Dominant category')}: {t(`categories.${cluster.dominantCategory}`,cluster.dominantCategory||'—')}</p>
                      {cluster.reportIds?.[0] && onOpenReport && (
                        <button
                          type="button"
                          onClick={() => onOpenReport(cluster.reportIds[0])}
                          className="mt-1 font-semibold text-brand-700 underline"
                        >
                          {t('analytics.openReportNumber', { id: cluster.reportIds[0] })}
                        </button>
                      )}
                    </div>
                  </Popup>
                </Circle>
              );
            })}
          </MapContainer>
        </div>

        {hotspotClusters.length === 0 ? (
          <p className="mt-3 text-xs text-charcoal-500">
            {t('analytics.noHotspots', { radius: hotspotRadiusKm })}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border-subtle rounded-md border border-border-subtle text-xs">
            {hotspotClusters.map((cluster) => (
              <li
                key={cluster.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
              >
                <div>
                  <p className="font-medium text-charcoal-900">
                    {t('analytics.hotspotItemTitle', {
                      count: cluster.reportCount,
                      lat: cluster.latitude.toFixed(4),
                      lng: cluster.longitude.toFixed(4),
                    })}
                  </p>
                  <p className="text-charcoal-500">
                    {cluster.categories.map((cat) => t(`categories.${cat}`, cat)).join(' · ')}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${getPriorityBadgeClasses(
                    cluster.priorityLevel
                  )}`}
                >
                  {t(
                    `priority.${cluster.priorityLevel}`,
                    formatPriorityLabel(cluster.priorityLevel)
                  )}{' '}
                  ({cluster.priorityScore}/100)
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Collector Performance */}
      <section className="rounded-lg border border-border-subtle bg-white">
        <div className="flex items-center gap-2 border-b border-border-subtle px-5 py-4">
          <Users className="h-4 w-4 text-brand-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-charcoal-900">
            {t('analytics.collectorPerformanceTitle')}
          </h3>
        </div>

        {collectorPerformance.length === 0 ? (
          <p className="px-5 py-8 text-sm text-charcoal-500">
            {t('analytics.noCollectors')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-muted/70 text-xs font-medium text-charcoal-500">
                <tr>
                  <th className="px-5 py-3">{t('analytics.colCollector')}</th>
                  <th className="px-5 py-3">{t('analytics.colAssigned')}</th>
                  <th className="px-5 py-3">{t('analytics.colPending')}</th>
                  <th className="px-5 py-3">{t('analytics.colCompleted')}</th>
                  <th className="px-5 py-3">{t('analytics.colAvgDuration')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {collectorPerformance.map((item) => (
                  <tr key={item.collectorId}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-charcoal-900">{item.fullName}</p>
                      <p className="text-xs text-charcoal-500">{item.email}</p>
                    </td>
                    <td className="px-5 py-3 text-charcoal-700">{item.assignedTasks}</td>
                    <td className="px-5 py-3 text-charcoal-700">{item.pendingTasks}</td>
                    <td className="px-5 py-3 font-medium text-brand-700">
                      {item.completedCollections}
                    </td>
                    <td className="px-5 py-3 text-charcoal-700">
                      {formatMinutes(item.avgCollectionDurationMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
