import { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ReportLocationMap } from '../components/reports/LocationPickerMap.jsx';
import StatusTimeline from '../components/reports/StatusTimeline.jsx';
import { StatusBadge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import { CardSkeleton } from '../components/ui/Skeleton.jsx';
import { disputeReportCollection, fetchNearbyReportFacilities, fetchReportById, resolveAssetUrl } from '../services/api.js';

const formatDateTime = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function ReportDetailsPage({
  reportId,
  user,
  onGoToLogin,
  onBackToMyReports,
}) {
  const { t } = useTranslation();
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [nearby, setNearby] = useState(null);
  const [radiusKm, setRadiusKm] = useState(25);
  const [disputeBusy, setDisputeBusy] = useState(false);

  useEffect(() => {
    if (!user) {
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    fetchReportById(reportId, controller.signal)
      .then((data) => { setReport(data.report); })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || t('common.loading'));
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [reportId, user, t]);

  useEffect(() => {
    if (!user || !reportId) return undefined;
    const controller = new AbortController();
    fetchNearbyReportFacilities(reportId, radiusKm, controller.signal)
      .then(setNearby)
      .catch((err) => { if (err.name !== 'AbortError') setNearby({ facilities: [] }); });
    return () => controller.abort();
  }, [reportId, radiusKm, user]);

  if (!user) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 sm:px-8">
        <Card padding="p-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('common.viewDetails')}
          </h1>
          <p className="mt-3 text-base text-charcoal-500">
            {t('myReports.signInPrompt')}
          </p>
          <div className="mt-8">
            <Button variant="primary" size="lg" onClick={onGoToLogin}>
              {t('common.signIn')}
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-12 sm:px-8 sm:py-16">
      <button
        type="button"
        onClick={onBackToMyReports}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-charcoal-500 transition-colors hover:text-forest-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('myReports.backToReports')}</span>
      </button>

      {isLoading && (
        <div className="mt-8">
          <CardSkeleton count={2} className="grid grid-cols-1 gap-6 lg:grid-cols-2" />
        </div>
      )}

      {!isLoading && error && (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error}
        </div>
      )}

      {!isLoading && !error && report && (
        <div className="mt-6 space-y-8 animate-fade-in">
          {/* Header */}
          <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-semibold text-charcoal-500">
                {t('myReports.reportNumber', { id: report.id })}
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-charcoal-900">
                {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-charcoal-500">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-charcoal-400" aria-hidden="true" />
                  <span>{t('myReports.submittedOn', { date: formatDateTime(report.createdAt) })}</span>
                </span>
                {report.resolvedAt && (
                  <span className="font-semibold text-emerald-700">
                    {t('myReports.resolvedOn', { date: formatDateTime(report.resolvedAt) })}
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-charcoal-500">{t('myReports.currentStatus')}</span>
              <StatusBadge status={report.status} />
            </div>
          </div>

          {report.status === 'rejected' && report.rejectionReason && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
              <p className="font-semibold">{t('myReports.rejectionReason')}</p>
              <p className="mt-1 text-red-800">{report.rejectionReason}</p>
            </div>
          )}

          <Card padding="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold text-charcoal-900">{t('facilities.nearbyForReport')}</h2><label className="flex items-center gap-2 text-xs text-charcoal-600">{t('facilities.searchRadius')}<select value={radiusKm} onChange={(e)=>setRadiusKm(Number(e.target.value))} className="rounded-md border border-border-default bg-white px-2 py-1.5 text-charcoal-900">{[5,10,25,50,100,250].map((r)=><option key={r} value={r}>{r} km</option>)}</select></label></div>
            {(nearby?.facilities || []).length ? <><div className="mt-3"><ReportLocationMap latitude={report.latitude} longitude={report.longitude} facilities={nearby.facilities} /></div><ul className="mt-3 grid gap-2 sm:grid-cols-2">{nearby.facilities.map((site) => <li key={site.id} className="rounded-md border border-border-subtle p-3 text-sm"><b>{site.name}</b> · {site.distanceKm.toFixed(1)} km<p className="mt-1 text-xs text-charcoal-500">{site.address}</p><p className="mt-1 text-xs text-charcoal-500">{site.acceptedMaterials.join(', ')} · {site.openingHours || t('facilities.hoursUnknown')}</p><a className="mt-1 inline-block text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${site.latitude},${site.longitude}`}>{t('facilities.directions')}</a></li>)}</ul></> : <p className="mt-3 text-sm text-charcoal-500">{t('facilities.noSuitableNearby', 'No verified suitable public site found within this radius. Do not transport hazardous or unsuitable waste yourself. Try a wider search radius or request collection.')}</p>}
          </Card>

          {/* Status timeline */}
          <Card padding="px-6 py-7">
            <h2 className="mb-6 font-display text-sm font-bold text-charcoal-900">
              {t('myReports.statusTimeline')}
            </h2>
            <StatusTimeline currentStatus={report.status} />
            {report.statusHistory?.some((entry) => ['collected', 'resolved'].includes(entry.status)) && ['collected','resolved'].includes(report.status) && <button type="button" disabled={disputeBusy} onClick={async () => { const reason = window.prompt(t('myReports.disputePrompt', 'Why is the collection marked complete incorrectly?')); if (!reason?.trim()) return; setDisputeBusy(true); try { const result = await disputeReportCollection(report.id, reason.trim()); setReport(result.report); } catch (error) { setError(error.message); } finally { setDisputeBusy(false); } }} className="mt-4 min-h-10 rounded-md border border-amber-700 px-4 py-2 text-sm font-semibold text-amber-900 disabled:opacity-60">{t('myReports.disputeCollection', 'Dispute collection')}</button>}
          </Card>

          {/* Photo & Details */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <Card padding="p-5">
                <h2 className="mb-3 font-display text-sm font-bold text-charcoal-900">
                  {t('myReports.submittedPhoto')}
                </h2>
                <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-muted">
                  <img
                    src={resolveAssetUrl(report.imagePath)}
                    alt={`${report.category} report #${report.id}`}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-6">
              <Card padding="p-5">
                <h2 className="font-display text-sm font-bold text-charcoal-900">
                  {t('myReports.description')}
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-charcoal-700">
                  {report.description}
                </p>
              </Card>

              <Card padding="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-charcoal-900">
                    {t('myReports.reportedLocation')}
                  </h2>
                  <span className="inline-flex items-center gap-1 text-xs text-charcoal-500">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    {Number(report.latitude).toFixed(6)}, {Number(report.longitude).toFixed(6)}
                  </span>
                </div>
                <ReportLocationMap
                  latitude={report.latitude}
                  longitude={report.longitude}
                />
              </Card>

              {Array.isArray(report.statusHistory) && report.statusHistory.length > 0 && (
                <Card padding="p-5">
                  <h2 className="mb-4 font-display text-sm font-bold text-charcoal-900">
                    {t('myReports.progressHistory')}
                  </h2>
                  <ol className="space-y-3 border-l-2 border-mint-100 pl-4 text-xs">
                    {report.statusHistory.map((entry) => (
                      <li key={entry.id} className="relative">
                        <span className="absolute top-1 -left-[21px] h-2.5 w-2.5 rounded-full bg-emerald-600 ring-4 ring-white" />
                        <p className="font-semibold text-charcoal-900">
                          {t(`actionLabels.${entry.action}`, entry.label)}
                        </p>
                        <p className="text-charcoal-500">{entry.performedByName ? `${entry.performedByName} · ` : ''}{formatDateTime(entry.createdAt)}</p>
                        {entry.note && <p className="mt-1 text-charcoal-600">{entry.note}</p>}
                      </li>
                    ))}
                  </ol>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
