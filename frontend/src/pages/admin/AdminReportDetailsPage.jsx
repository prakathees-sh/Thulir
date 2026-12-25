import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MapPin,
  QrCode,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { ReportLocationMap } from '../../components/reports/LocationPickerMap.jsx';
import StatusTimeline from '../../components/reports/StatusTimeline.jsx';
import {
  PRIORITY_LEVEL_OPTIONS,
  SEVERITY_OPTIONS,
  formatPriorityLabel,
  formatReportStatus,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../../config/navigation.js';
import {
  assignAdminReportCollector,
  fetchAdminCollectors,
  fetchAdminReportById,
  overrideAdminReportPriority,
  rejectAdminReport,
  requestAdminRecollection,
  reopenAdminReport,
  resolveAdminReport,
  resolveAssetUrl,
  startAdminReportReview,
  updateAdminReportPriority,
  verifyAdminReport,
  fetchAdminRecommendations,
  sendOrganizationRequests,
  fetchPotentialDuplicates,
  updateReportRelationship,
  fetchAdminImageReview,
  completeAdminImageReview,
  fetchAdminTeams,
  dispatchAdminReportToTeam,
} from '../../services/api.js';

const formatDateTime = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const ACTION_KEYS = {
  submitted: 'actionLabels.submitted',
  review_started: 'actionLabels.review_started',
  verified: 'actionLabels.verified',
  rejected: 'actionLabels.rejected',
  priority_updated: 'actionLabels.priority_updated',
  priority_overridden: 'actionLabels.priority_overridden',
  assigned: 'actionLabels.assigned',
  reassigned: 'actionLabels.reassigned',
  assignment_verified: 'actionLabels.assignment_verified',
  collection_started: 'actionLabels.collection_started',
  collected: 'actionLabels.collected',
  partially_collected: 'actionLabels.partially_collected',
  collection_blocked: 'actionLabels.collection_blocked',
  collection_disputed: 'actionLabels.collection_disputed',
  reopened: 'actionLabels.reopened',
  recollection_requested: 'actionLabels.recollection_requested',
  resolved: 'actionLabels.resolved',
};

export default function AdminReportDetailsPage({ reportId, onBack, onOpenReport }) {
  const { t } = useTranslation();
  const [report, setReport] = useState(null);
  const [collectors, setCollectors] = useState([]);
  const [recommendations, setRecommendations] = useState(null);
  const [duplicates,setDuplicates]=useState([]);
  const [imageReview, setImageReview] = useState(null);
  const [imageReviewDecision, setImageReviewDecision] = useState('reviewed');
  const [imageReviewNotes, setImageReviewNotes] = useState('');
  const [recommendationRadius, setRecommendationRadius] = useState(25);
  const [organizationSelection, setOrganizationSelection] = useState([]);
  const [requestMessage, setRequestMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Review / Reject state
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Priority state
  const [severityLevel, setSeverityLevel] = useState('unassessed');
  const [nearSensitiveLocation, setNearSensitiveLocation] = useState(false);
  const [overrideLevel, setOverrideLevel] = useState('high');
  const [overrideScore, setOverrideScore] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  // Collector assignment state
  const [selectedCollectorId, setSelectedCollectorId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [dispatchType, setDispatchType] = useState('');
  const [dispatchTeams, setDispatchTeams] = useState([]);
  const [dispatchTeamId, setDispatchTeamId] = useState('');
  const [dispatchLeaderId, setDispatchLeaderId] = useState('');
  const [dispatchInstructions, setDispatchInstructions] = useState('');
  const [dispatchReason, setDispatchReason] = useState('');
  const [dispatchDueAt, setDispatchDueAt] = useState('');
  const [confirmOutsideZone, setConfirmOutsideZone] = useState(false);
  const [dispatchLoading, setDispatchLoading] = useState(false);

  // Resolution review state (M4)
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [recollectionOpen, setRecollectionOpen] = useState(false);
  const [recollectionReason, setRecollectionReason] = useState('');

  const syncFormFields = (loaded) => {
    setSeverityLevel(loaded.severityLevel || 'unassessed');
    setNearSensitiveLocation(Boolean(loaded.nearSensitiveLocation));
    setOverrideLevel(loaded.priority?.overrideLevel || loaded.priority?.level || 'high');
    setOverrideScore(
      loaded.priority?.overrideScore !== null && loaded.priority?.overrideScore !== undefined
        ? String(loaded.priority.overrideScore)
        : ''
    );
    setSelectedCollectorId(loaded.assignedCollector?.id ? String(loaded.assignedCollector.id) : '');
  };

  const loadData = useCallback(
    async (signal) => {
      setIsLoading(true);
      setError(null);
      try {
        const [reportRes, collectorsRes, recommendationRes,duplicateRes,imageReviewRes] = await Promise.all([
          fetchAdminReportById(reportId, signal),
          fetchAdminCollectors(signal),
          fetchAdminRecommendations(reportId, recommendationRadius, signal),
          fetchPotentialDuplicates(reportId,signal),
          fetchAdminImageReview(reportId, signal).catch(() => null),
        ]);
        setReport(reportRes.report);
        syncFormFields(reportRes.report);
        setCollectors(collectorsRes.collectors || []);
        setRecommendations(recommendationRes);
        setDuplicates(duplicateRes.suggestions||[]);
        setImageReview(imageReviewRes?.imageReview || null);
        setImageReviewDecision(imageReviewRes?.imageReview?.decision || 'reviewed');
        setImageReviewNotes(imageReviewRes?.imageReview?.notes || '');
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || t('adminReportDetails.loadError'));
      } finally {
        setIsLoading(false);
      }
    },
    [reportId, recommendationRadius, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const refreshCollectors = async () => {
    try {
      const res = await fetchAdminCollectors();
      setCollectors(res.collectors || []);
    } catch {
      // Non-blocking refresh
    }
  };

  const runAction = async (fn, onSuccessExtra) => {
    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fn();
      if (res?.report) {
        setReport(res.report);
        syncFormFields(res.report);
      }
      setActionSuccess(res?.message || t('common.actionCompleted'));
      if (onSuccessExtra) onSuccessExtra();
      await refreshCollectors();
    } catch (err) {
      setActionError(err.message || t('common.actionFailed'));
    } finally {
      setActionBusy(false);
    }
  };

  const openDispatch = async (organizationType) => {
    setDispatchType(organizationType); setDispatchLoading(true); setDispatchTeamId(''); setDispatchLeaderId(''); setDispatchReason(''); setConfirmOutsideZone(false); setActionError(null);
    try { const result=await fetchAdminTeams({reportId:report.id,organizationType}); setDispatchTeams(result.teams||[]); }
    catch(e){setActionError(e.message);} finally{setDispatchLoading(false);}
  };
  const selectedTeam=dispatchTeams.find(team=>String(team.id)===dispatchTeamId);
  const teamReassignmentRequired=Boolean(report?.assignedCollector||report?.assignmentHistory?.some(item=>item.isActive))&&['assigned','in_progress','collected'].includes(report?.status);
  const confirmDispatch=()=>runAction(async()=>{const result=await dispatchAdminReportToTeam(report.id,{teamId:Number(dispatchTeamId),collectorId:dispatchLeaderId?Number(dispatchLeaderId):undefined,instructions:dispatchInstructions,reason:dispatchReason,dueAt:dispatchDueAt||undefined,confirmOutsideZone});setDispatchType('');setDispatchInstructions('');setDispatchReason('');setDispatchDueAt('');setConfirmOutsideZone(false);await loadData();return result;});

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-charcoal-500">
        {t('adminReportDetails.loading')}
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-charcoal-500 hover:text-charcoal-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('adminReportDetails.backToReports')}</span>
        </button>
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error || t('adminReportDetails.notFound')}
        </div>
      </div>
    );
  }

  const isSubmitted = report.status === 'submitted';
  const isUnderReview = report.status === 'under_review';
  const isVerified = report.verificationStatus === 'verified';
  const isRejected = report.status === 'rejected';
  const isAssigned = report.status === 'assigned';
  const isClosed = ['rejected', 'collected', 'resolved'].includes(report.status);
  const canReject = isSubmitted || isUnderReview;
  const canAssign = isVerified && (isUnderReview || isAssigned);
  const isReassigning =
    Boolean(report.assignedCollector) &&
    selectedCollectorId !== '' &&
    Number(selectedCollectorId) !== report.assignedCollector.id;

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-charcoal-500 transition-colors hover:text-charcoal-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('adminReportDetails.backToReports')}</span>
      </button>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-charcoal-500">
            {t('myReports.reportNumber', { id: report.id })}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-charcoal-900">
            {report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category)}
          </h2>
          {report.isDemo && <span className="mt-2 inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-inset ring-amber-200">{t('organizations.simulated','Simulated demo data')}</span>}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-charcoal-400" aria-hidden="true" />
              {t('adminReportDetails.submittedOn', { date: formatDateTime(report.createdAt) })}
            </span>
            <span>{t('adminReportDetails.reportedBy', { name: report.citizenName })}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${getPriorityBadgeClasses(
              report.priority.level
            )}`}
          >
            {t('adminReportDetails.priorityBadge', {
              level: t(`priority.${report.priority.level}`, formatPriorityLabel(report.priority.level)),
              score: report.priority.score,
            })}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${getStatusBadgeClasses(
              report.status
            )}`}
          >
            {t(`status.${report.status}`, formatReportStatus(report.status))}
          </span>
          {isVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {t('adminReportDetails.verified')}
            </span>
          )}
        </div>
      </div>

      {/* Feedback banners */}
      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          className="rounded-md border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-700"
        >
          {actionSuccess}
        </div>
      )}

      <section className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold text-charcoal-900">{t('intelligence.duplicateTitle','Potential duplicate reports')}</h3><p className="mt-1 text-xs text-charcoal-500">{t('intelligence.duplicateHelp','Suggestions never merge, delete or reject a citizen report automatically.')}</p>{duplicates.length?<div className="mt-3 space-y-2">{duplicates.map(item=><div key={item.reportId} className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-subtle p-3 text-xs"><div><b>#{item.reportId}</b> · {item.distanceKm.toFixed(2)} km · {t(`categories.${item.category}`,item.category)}<p className="mt-1 text-charcoal-500">{formatDateTime(item.createdAt)} · {item.reason} · {item.relationshipStatus}</p></div><div className="flex gap-2"><button type="button" onClick={()=>onOpenReport?.(item.reportId)} className="font-semibold text-brand-700 underline">{t('intelligence.viewRelated','View related')}</button>{item.relationshipStatus!=='marked'&&<><button type="button" disabled={actionBusy} onClick={()=>runAction(async()=>{const result=await updateReportRelationship(report.id,item.reportId,'mark');setDuplicates(current=>current.map(x=>x.reportId===item.reportId?{...x,relationshipStatus:'marked'}:x));return result;})} className="rounded bg-brand-700 px-2 py-1 text-white">{t('intelligence.markRelated','Mark related')}</button><button type="button" disabled={actionBusy} onClick={()=>runAction(async()=>{const result=await updateReportRelationship(report.id,item.reportId,'dismiss');setDuplicates(current=>current.filter(x=>x.reportId!==item.reportId));return result;})} className="rounded border px-2 py-1">{t('intelligence.dismiss','Dismiss')}</button></>}</div></div>)}</div>:<p className="mt-3 text-xs text-charcoal-500">{t('intelligence.noDuplicates','No potential duplicates found.')}</p>}</section>

      <section className="rounded-lg border border-border-subtle bg-white p-5"><h3 className="text-sm font-semibold text-charcoal-900">{t('intelligence.hotspotMembership','Nearby hotspot')}</h3>{report.hotspotMembership?<p className="mt-2 text-xs text-charcoal-600">{report.hotspotMembership.unresolvedCount} {t('intelligence.unresolvedReports','unresolved reports')} · {report.hotspotMembership.averagePriority}/100 {t('intelligence.averagePriority','average priority')} · {t(`categories.${report.hotspotMembership.dominantCategory}`,report.hotspotMembership.dominantCategory)}</p>:<p className="mt-2 text-xs text-charcoal-500">{t('intelligence.noHotspotMembership','This report is not currently part of a hotspot with the configured minimum count.')}</p>}</section>

      <section className="rounded-lg border border-border-subtle bg-white p-5">
        <h3 className="text-sm font-semibold text-charcoal-900">{t('adminReportDetails.recommendedOrganizations', 'Recommended organizations')}</h3>
        <div className="mt-3 flex flex-wrap gap-2">{(recommendations?.workers||[]).filter(w=>w.eligible).map(worker=><span key={worker.id} className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] text-brand-800">{worker.fullName} · {worker.activeAssignments}/{worker.maxActiveTasks} · {t(`workforce.band.${worker.workloadBand}`,worker.workloadBand)}</span>)}</div>
        <p className="mt-1 text-xs text-charcoal-500">{t('adminReportDetails.demoRequestNote', 'Recommendations use the report location. Approximate municipality matches should be reviewed; sending creates an in-app Thulir request only.')}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-charcoal-700">{t('adminReportDetails.municipality', 'Municipality')}</p>
            {recommendations?.organizations?.municipality ? (() => { const org = recommendations.organizations.municipality; return <label className="flex gap-2 rounded-md border border-border-subtle p-3 text-xs"><input type="checkbox" checked={organizationSelection.includes(org.id)} onChange={(e) => setOrganizationSelection(e.target.checked ? [...new Set([...organizationSelection, org.id])] : organizationSelection.filter((id) => id !== org.id))}/><span><b>{org.name}</b><br/>{org.reason}<br/>{org.distanceKm.toFixed(1)} km{org.isDemo ? ' · Demo' : ''}</span></label>; })() : <p className="rounded-md bg-surface-muted/50 p-3 text-xs text-charcoal-500">{t('adminReportDetails.noMunicipality', 'No jurisdiction match found. Select an organization manually from the list below if appropriate.')}</p>}
            <p className="text-xs font-semibold text-charcoal-700">{t('adminReportDetails.nearbyNgos', 'Nearby eligible NGOs')}</p>
            {(recommendations?.organizations?.ngos || []).length ? recommendations.organizations.ngos.map((org) => <label key={org.id} className="flex gap-2 rounded-md border border-border-subtle p-3 text-xs"><input type="checkbox" checked={organizationSelection.includes(org.id)} onChange={(e) => setOrganizationSelection(e.target.checked ? [...new Set([...organizationSelection, org.id])] : organizationSelection.filter((id) => id !== org.id))}/><span><b>{org.name}</b> · {org.distanceKm.toFixed(1)} km<br/>{org.supportedActivities || org.supportedCategories.join(', ')} · {org.availability}{org.isDemo ? ' · Demo' : ''}</span></label>) : <p className="text-xs text-charcoal-500">{t('adminReportDetails.noNgos', 'No nearby NGO matches this waste category.')}</p>}
          </div>
          <div className="min-h-48 overflow-hidden rounded-md border border-border-subtle bg-surface-muted/40">
            <a className="flex h-full min-h-48 items-center justify-center text-sm text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=12/${report.latitude}/${report.longitude}`}>{t('adminReportDetails.openMapPreview', 'Open report location map preview')}</a>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
          <input value={requestMessage} onChange={(e) => setRequestMessage(e.target.value)} placeholder={t('adminReportDetails.organizationRequestMessage', 'Add a request message (optional)')} className="rounded-md border border-border-default bg-white px-3 py-2 text-xs text-charcoal-900" />
          <button type="button" disabled={actionBusy || !organizationSelection.length} onClick={() => runAction(async () => { const result = await sendOrganizationRequests(report.id, organizationSelection, requestMessage); setOrganizationSelection([]); setRequestMessage(''); return result; })} className="rounded-md bg-brand-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{t('adminReportDetails.sendOrganizationRequest', 'Send request')}</button>
        </div>
      </section>

      <section className="rounded-lg border border-border-subtle bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold text-charcoal-900">{t('adminReportDetails.nearbyDropOffSites', 'Nearby drop-off sites')}</h3><label className="flex items-center gap-2 text-xs text-charcoal-600">{t('facilities.searchRadius')}<select value={recommendationRadius} onChange={(e)=>setRecommendationRadius(Number(e.target.value))} className="rounded-md border border-border-default bg-white px-2 py-1.5 text-charcoal-900">{[5,10,25,50,100,250].map((radius)=><option key={radius} value={radius}>{radius} km</option>)}</select></label></div>
        {(recommendations?.facilities || []).length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">{recommendations.facilities.slice(0, 6).map((site) => <li key={site.id} className="rounded-md border border-border-subtle p-3 text-xs"><b>{site.name}</b> · {site.distanceKm.toFixed(1)} km<p className="mt-1 text-charcoal-500">{site.acceptedMaterials.join(', ')} · {site.openingHours || t('facilities.hoursUnknown', 'Hours not provided')}</p><a className="mt-1 inline-block text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${site.latitude},${site.longitude}`}>{t('facilities.directions', 'Directions')}</a></li>)}</ul> : <p className="mt-3 text-xs text-charcoal-500">{t('adminReportDetails.noDropOffSites', 'No approved nearby site accepts this reported waste category. Wider search can be configured.')}</p>}
      </section>

      {/* Status Timeline */}
      <div className="rounded-lg border border-border-subtle bg-surface-muted/60 px-6 py-6">
        <h3 className="mb-5 text-sm font-semibold text-charcoal-900">
          {t('adminReportDetails.statusTimeline')}
        </h3>
        <StatusTimeline currentStatus={report.status} />
        {report.status === 'resolved' && <button type="button" disabled={actionBusy} onClick={() => { const reason = window.prompt(t('adminReportDetails.reopenReasonPrompt', 'Why is this report being reopened?')) || ''; if (reason.trim().length >= 5) runAction(() => reopenAdminReport(report.id, reason.trim())); }} className="mt-4 min-h-10 rounded-md border border-amber-700 px-4 py-2 text-sm font-semibold text-amber-900">{t('adminReportDetails.reopenReport', 'Reopen report')}</button>}
      </div>

      {/* Main 2-column content */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Evidence & Info */}
        <div className="space-y-6 lg:col-span-7">
          <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-muted">
            <img
              src={resolveAssetUrl(report.imagePath)}
              alt={`${t(`categories.${report.category}`, report.category)} #${report.id}`}
              className="aspect-[4/3] w-full object-cover"
            />
          </div>

          <section className="rounded-card border border-border-subtle bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal-900">{t('imageReview.title')}</h3>
                <p className="mt-1 text-xs leading-relaxed text-charcoal-500">{t('imageReview.advisory')}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${imageReview?.reviewStatus === 'completed' ? 'bg-emerald-50 text-emerald-800' : 'bg-surface-muted text-charcoal-600'}`}>
                {t(`imageReview.reviewStatus.${imageReview?.reviewStatus || 'pending'}`)}
              </span>
            </div>
            <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-control bg-surface-muted/70 p-3"><dt className="text-charcoal-500">{t('imageReview.analysisStatus')}</dt><dd className="mt-1 font-semibold text-charcoal-900">{t(`imageReview.analysis.${imageReview?.analysisStatus || 'unavailable'}`)}</dd></div>
              {imageReview?.generationLikelihood !== null && imageReview?.generationLikelihood !== undefined && <div className="rounded-control bg-surface-muted/70 p-3"><dt className="text-charcoal-500">{t('imageReview.likelihood')}</dt><dd className="mt-1 font-semibold text-charcoal-900">{Math.round(imageReview.generationLikelihood * 100)}% · {imageReview.providerName}</dd></div>}
              <div className="rounded-control bg-surface-muted/70 p-3 sm:col-span-2"><dt className="text-charcoal-500">{t('imageReview.analysisTime')}</dt><dd className="mt-1 font-medium text-charcoal-900">{imageReview?.analyzedAt ? formatDateTime(imageReview.analyzedAt) : '—'}</dd></div>
            </dl>
            {!!imageReview?.reasons?.length && <ul className="mt-3 list-inside list-disc space-y-1 text-xs text-charcoal-600">{imageReview.reasons.map((reason, index) => <li key={`${index}-${reason}`}>{reason}</li>)}</ul>}
            <div className="mt-4 border-t border-border-subtle pt-4">
              <h4 className="text-xs font-semibold text-charcoal-900">{t('imageReview.duplicateMatches', { count: imageReview?.duplicateMatches?.length || 0 })}</h4>
              {imageReview?.duplicateMatches?.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{imageReview.duplicateMatches.map((match) => <a key={match.id} href={resolveAssetUrl(match.imagePath)} target="_blank" rel="noreferrer" className="group flex min-w-0 items-center gap-3 rounded-control border border-border-subtle p-2 transition-colors hover:border-emerald-500"><img src={resolveAssetUrl(match.imagePath)} alt={t('imageReview.compareAlt', { id: match.id })} className="h-16 w-16 shrink-0 rounded object-cover"/><span className="min-w-0 text-xs"><span className="block font-semibold text-brand-700 underline">{t('imageReview.reportReference', { id: match.id })}</span><span className="mt-1 block text-charcoal-500">{t(`categories.${match.category}`, match.category)} · {t(`status.${match.status}`, match.status)}</span><span className="mt-1 block text-charcoal-400">{formatDateTime(match.createdAt)}</span></span></a>)}</div> : <p className="mt-2 text-xs text-charcoal-500">{t('imageReview.noDuplicates')}</p>}
            </div>
            <div className="mt-4 border-t border-border-subtle pt-4">
              <label htmlFor="image-review-decision" className="block text-xs font-medium text-charcoal-700">{t('imageReview.decision')}</label>
              <select id="image-review-decision" value={imageReviewDecision} onChange={(event) => setImageReviewDecision(event.target.value)} className="mt-1.5 block min-h-10 w-full rounded-control border border-border-default bg-white px-3 text-sm text-charcoal-900 sm:max-w-xs"><option value="no_concern">{t('imageReview.decisions.no_concern')}</option><option value="reviewed">{t('imageReview.decisions.reviewed')}</option><option value="follow_up">{t('imageReview.decisions.follow_up')}</option></select>
              <label htmlFor="image-review-notes" className="mt-3 block text-xs font-medium text-charcoal-700">{t('imageReview.notes')}</label>
              <textarea id="image-review-notes" rows={3} maxLength={2000} value={imageReviewNotes} onChange={(event) => setImageReviewNotes(event.target.value)} className="mt-1.5 block w-full rounded-control border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900" />
              <button type="button" disabled={actionBusy} onClick={() => runAction(async () => { const result = await completeAdminImageReview(report.id, imageReviewDecision, imageReviewNotes); const updated = await fetchAdminImageReview(report.id); setImageReview(updated.imageReview); return result; })} className="mt-3 min-h-10 rounded-control bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:opacity-60">{t(imageReview?.reviewStatus === 'completed' ? 'imageReview.updateReview' : 'imageReview.completeReview')}</button>
              {imageReview?.reviewedAt && <p className="mt-2 text-xs text-charcoal-500">{t('imageReview.reviewedAt', { date: formatDateTime(imageReview.reviewedAt) })}</p>}
            </div>
          </section>

          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('adminReportDetails.description')}
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-charcoal-700">
              {report.description}
            </p>
          </section>

          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('adminReportDetails.location')}
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-charcoal-500">
                <MapPin className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                {Number(report.latitude).toFixed(6)}, {Number(report.longitude).toFixed(6)}
              </span>
            </div>
            <ReportLocationMap latitude={report.latitude} longitude={report.longitude} />
          </section>

          {/* Status History */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('adminReportDetails.history')}
            </h3>
            <ol className="mt-4 space-y-4 border-l border-border-subtle pl-4">
              {(report.statusHistory || []).map((entry) => (
                <li key={entry.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full bg-brand-700 ring-4 ring-white" />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-charcoal-900">
                      {ACTION_KEYS[entry.action] ? t(ACTION_KEYS[entry.action]) : entry.action}
                    </p>
                    <span className="text-xs text-charcoal-400">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-charcoal-500">
                    {t('adminReportDetails.performedBy', {
                      name: entry.performedByName,
                      role: t(`roles.${entry.performedByRole}`, entry.performedByRole),
                    })}
                    {entry.fromStatus && entry.toStatus !== entry.fromStatus
                      ? ` · ${t(`status.${entry.fromStatus}`, formatReportStatus(entry.fromStatus))} → ${t(`status.${entry.toStatus}`, formatReportStatus(entry.toStatus))}`
                      : ''}
                  </p>
                  {entry.note && (
                    <p className="mt-1 text-xs text-charcoal-700">{entry.note}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right: Review, Priority & Assignment Controls */}
        <div className="space-y-6 lg:col-span-5">
          {/* Review Workflow Card */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('adminReportDetails.reviewTitle')}
            </h3>
            <dl className="mt-3 space-y-2 text-xs text-charcoal-600">
              <div className="flex justify-between">
                <dt>{t('adminReportDetails.verificationStatus')}</dt>
                <dd className="font-semibold capitalize text-charcoal-900">
                  {report.verificationStatus}
                </dd>
              </div>
              {report.verifiedByName && (
                <div className="flex justify-between">
                  <dt>{t('adminReportDetails.verifiedBy')}</dt>
                  <dd className="text-charcoal-900">
                    {report.verifiedByName} ({formatDateTime(report.verifiedAt)})
                  </dd>
                </div>
              )}
              {isRejected && report.rejectionReason && (
                <div className="mt-2 rounded-md border border-red-200 bg-red-50 p-3 text-red-800">
                  <p className="font-semibold">
                    {t('adminReportDetails.rejectedBy', { name: report.rejectedByName || t('roles.admin') })}
                  </p>
                  <p className="mt-0.5">{report.rejectionReason}</p>
                </div>
              )}
            </dl>

            {!isClosed && (
              <div className="mt-4 space-y-3 border-t border-border-subtle pt-4">
                {isSubmitted && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => runAction(() => startAdminReportReview(report.id))}
                    className="w-full rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:opacity-60"
                  >
                    {t('adminReportDetails.startReview')}
                  </button>
                )}

                {isUnderReview && !isVerified && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      runAction(() =>
                        verifyAdminReport(report.id, {
                          severityLevel,
                          nearSensitiveLocation,
                        })
                      )
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t('adminReportDetails.acceptVerify')}</span>
                  </button>
                )}

                {canReject && !rejectOpen && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => setRejectOpen(true)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{t('adminReportDetails.rejectReport')}</span>
                  </button>
                )}

                {canReject && rejectOpen && (
                  <div className="space-y-2.5 rounded-md border border-red-200 bg-red-50/60 p-3">
                    <label
                      htmlFor="reject-reason"
                      className="block text-xs font-medium text-red-900"
                    >
                      {t('adminReportDetails.rejectReasonLabel')}
                    </label>
                    <textarea
                      id="reject-reason"
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder={t('adminReportDetails.rejectReasonPlaceholder')}
                      className="block w-full rounded-md border border-red-200 bg-white px-3 py-2 text-xs text-charcoal-900 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionBusy || rejectReason.trim().length < 5}
                        onClick={() =>
                          runAction(
                            () => rejectAdminReport(report.id, rejectReason.trim()),
                            () => {
                              setRejectOpen(false);
                              setRejectReason('');
                            }
                          )
                        }
                        className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        {t('adminReportDetails.confirmReject')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectOpen(false);
                          setRejectReason('');
                        }}
                        className="text-xs font-medium text-charcoal-600 hover:text-charcoal-900"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Rule-Based Priority Engine Card */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-charcoal-900">
                  {t('adminReportDetails.priorityTitle')}
                </h3>
                <p className="mt-0.5 text-[11px] text-charcoal-400">
                  {t('adminReportDetails.prioritySubtitle')}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${getPriorityBadgeClasses(
                  report.priority.level
                )}`}
              >
                {report.priority.score}/100 · {t(`priority.${report.priority.level}`, formatPriorityLabel(report.priority.level))}
              </span>
            </div>

            {report.priority.isOverridden && (
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">
                  {t('adminReportDetails.overrideActive', {
                    level: t(`priority.${report.priority.overrideLevel}`, formatPriorityLabel(report.priority.overrideLevel)),
                    score: report.priority.score,
                  })}
                </p>
                <p className="mt-0.5">
                  {t('adminReportDetails.overrideReasonText', { reason: report.priority.overrideReason })}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-800">
                  {t('adminReportDetails.calculatedScoreText', {
                    score: report.priority.calculatedScore,
                    level: t(`priority.${report.priority.calculatedLevel}`, formatPriorityLabel(report.priority.calculatedLevel)),
                  })}
                </p>
              </div>
            )}

            {/* Breakdown */}
            <ul className="mt-4 divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface-muted/40 text-xs">
              {(report.priority.factors || []).map((factor) => (
                <li key={factor.key} className="flex items-start justify-between gap-3 px-3 py-2">
                  <div>
                    <p className="font-medium text-charcoal-800">{factor.label}</p>
                    <p className="text-charcoal-500">{factor.detail}</p>
                  </div>
                  <span className="shrink-0 font-semibold text-brand-700">
                    +{factor.points}
                  </span>
                </li>
              ))}
            </ul>

            {/* Recalculate inputs */}
            <div className="mt-4 space-y-3 border-t border-border-subtle pt-4">
              <div>
                <label
                  htmlFor="admin-severity"
                  className="block text-xs font-medium text-charcoal-700"
                >
                  {t('adminReportDetails.adminSeverity')}
                </label>
                <select
                  id="admin-severity"
                  value={severityLevel}
                  onChange={(e) => setSeverityLevel(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-1.5 text-xs text-charcoal-900 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
                >
                  {SEVERITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {t(`severity.${opt.value}`, opt.label)}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2 text-xs text-charcoal-700">
                <input
                  type="checkbox"
                  checked={nearSensitiveLocation}
                  onChange={(e) => setNearSensitiveLocation(e.target.checked)}
                  className="mt-0.5 rounded border-border-default text-brand-700 focus:ring-brand-700"
                />
                <span>{t('adminReportDetails.nearSensitiveLocation')}</span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    runAction(() =>
                      updateAdminReportPriority(report.id, {
                        severityLevel,
                        nearSensitiveLocation,
                      })
                    )
                  }
                  className="rounded-md border border-border-default bg-white px-3 py-1.5 text-xs font-medium text-charcoal-700 hover:border-brand-700 hover:text-brand-700 disabled:opacity-60"
                >
                  {t('adminReportDetails.recalculateScore')}
                </button>
                {report.priority.isOverridden && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      runAction(() =>
                        updateAdminReportPriority(report.id, {
                          severityLevel,
                          nearSensitiveLocation,
                          clearOverride: true,
                        })
                      )
                    }
                    className="rounded-md border border-border-default bg-white px-3 py-1.5 text-xs font-medium text-amber-800 hover:border-amber-400 disabled:opacity-60"
                  >
                    {t('adminReportDetails.clearOverride')}
                  </button>
                )}
              </div>
            </div>

            {/* Override */}
            <div className="mt-4 space-y-2.5 border-t border-border-subtle pt-4">
              <p className="text-xs font-semibold text-charcoal-800">
                {t('adminReportDetails.manualOverrideTitle')}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="override-level" className="block text-[11px] text-charcoal-500">
                    {t('adminReportDetails.levelLabel')}
                  </label>
                  <select
                    id="override-level"
                    value={overrideLevel}
                    onChange={(e) => setOverrideLevel(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-border-default bg-white px-2.5 py-1.5 text-xs text-charcoal-900"
                  >
                    {PRIORITY_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(`priority.${opt.value}`, opt.label)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="override-score" className="block text-[11px] text-charcoal-500">
                    {t('adminReportDetails.scoreOptional')}
                  </label>
                  <input
                    id="override-score"
                    type="number"
                    min={0}
                    max={100}
                    value={overrideScore}
                    onChange={(e) => setOverrideScore(e.target.value)}
                    placeholder={t('adminReportDetails.scoreAutoPlaceholder')}
                    className="mt-1 block w-full rounded-md border border-border-default bg-white px-2.5 py-1.5 text-xs text-charcoal-900"
                  />
                </div>
              </div>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder={t('adminReportDetails.overrideReasonPlaceholder')}
                className="block w-full rounded-md border border-border-default bg-white px-3 py-1.5 text-xs text-charcoal-900"
              />
              <button
                type="button"
                disabled={actionBusy || overrideReason.trim().length < 5}
                onClick={() =>
                  runAction(
                    () =>
                      overrideAdminReportPriority(report.id, {
                        overrideLevel,
                        overrideScore: overrideScore === '' ? null : Number(overrideScore),
                        reason: overrideReason.trim(),
                      }),
                    () => setOverrideReason('')
                  )
                }
                className="rounded-md bg-charcoal-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-charcoal-700 disabled:opacity-60"
              >
                {t('adminReportDetails.applyOverride')}
              </button>
            </div>
          </section>

          {/* Workforce dispatch uses the existing report assignment and QR lifecycle. */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <div className="flex items-center gap-2"><Truck className="h-4 w-4 text-brand-700"/><h3 className="text-sm font-semibold text-charcoal-900">{t('dispatch.title','Priority-based team dispatch')}</h3></div>
            <p className="mt-1 text-xs text-charcoal-500">{t('dispatch.help','Select an organization type, review eligible teams, then explicitly confirm dispatch. Recommendations are advisory.')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" disabled={!canAssign||actionBusy} onClick={()=>openDispatch('ngo')} className="rounded-md bg-emerald-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{t('dispatch.sendToNgo','Send to NGO')}</button><button type="button" disabled={!canAssign||actionBusy} onClick={()=>openDispatch('municipality')} className="rounded-md bg-forest-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{t('dispatch.sendToMunicipality','Send to Municipality')}</button></div>
            {!isVerified&&!isClosed&&<p className="mt-2 text-xs text-amber-800">{t('adminReportDetails.verifyBeforeAssign')}</p>}
            {dispatchType&&<div className="mt-4 space-y-3 rounded-md border border-border-subtle bg-surface-muted/40 p-3"><div className="flex justify-between"><b className="text-sm">{dispatchType==='ngo'?t('dispatch.ngoTeams','Eligible NGO teams'):t('dispatch.municipalTeams','Eligible municipal teams')}</b><button type="button" onClick={()=>setDispatchType('')} className="text-xs underline">{t('common.cancel','Cancel')}</button></div>{dispatchLoading?<p className="text-xs text-charcoal-500">{t('common.loading','Loading…')}</p>:<><label className="block text-xs">{t('dispatch.selectTeam','Select team')}<select value={dispatchTeamId} onChange={e=>{setDispatchTeamId(e.target.value);setDispatchLeaderId('');setConfirmOutsideZone(false);}} className="mt-1 w-full rounded border bg-white px-2 py-2 text-sm"><option value="">{t('dispatch.chooseTeam','Choose eligible team')}</option>{dispatchTeams.map(team=><option key={team.id} value={team.id} disabled={!team.eligible}>{team.name} · {team.primaryZone} · {team.activeAssignments}/{team.taskCapacity}{team.eligible?'':' · '+team.recommendationReason}</option>)}</select></label>{dispatchTeams.length===0&&<p className="text-xs text-amber-800">{t('dispatch.noEligibleTeams','No eligible teams found for this organization type. Review the category routing and workforce availability.')}</p>}{selectedTeam&&<div className="rounded border border-border-subtle bg-white p-3 text-xs"><b>{selectedTeam.name}</b> · {selectedTeam.organizationName}<p className="mt-1">{t('dispatch.coverage','Coverage')}: {selectedTeam.zones.join(', ')} · {selectedTeam.specialization.replaceAll('_',' ')}</p><p>{t('dispatch.teamStats','{{count}} employees · {{availability}} · {{active}} active / {{capacity}} capacity',{count:selectedTeam.employeeCount,availability:selectedTeam.availability,active:selectedTeam.activeAssignments,capacity:selectedTeam.taskCapacity})}</p><p className="mt-1 font-medium text-emerald-800">{selectedTeam.recommendationReason}</p>{selectedTeam.requiresZoneConfirmation&&<label className="mt-2 flex items-start gap-2 text-amber-900"><input type="checkbox" checked={confirmOutsideZone} onChange={e=>setConfirmOutsideZone(e.target.checked)}/>{t('dispatch.confirmOutsideZone','Confirm this neighboring zone can serve the report location.')}</label>}{selectedTeam.leader&&<label className="mt-3 block">{t('dispatch.teamLeader','Team leader')}<select value={dispatchLeaderId||String(selectedTeam.leaderEmployeeId||'')} onChange={e=>setDispatchLeaderId(e.target.value)} className="mt-1 w-full rounded border px-2 py-2"><option value={selectedTeam.leaderEmployeeId} disabled={!selectedTeam.leader.available}>{selectedTeam.leader.fullName} · {t('dispatch.recommended','recommended')}</option>{(selectedTeam.employees||[]).filter(w=>w.isActive&&w.id!==selectedTeam.leaderEmployeeId).map(w=><option key={w.id} value={w.id} disabled={!w.available}>{w.fullName} · {w.workerRole}{w.available?'':' · unavailable'}</option>)}</select></label>}</div>}{teamReassignmentRequired&&<label className="block text-xs">{t('dispatch.reassignmentReason','Reassignment reason (required)')}<textarea required minLength={5} maxLength={500} rows={2} value={dispatchReason} onChange={e=>setDispatchReason(e.target.value)} className="mt-1 w-full rounded border bg-white px-3 py-2 text-sm"/></label>}<label className="block text-xs">{t('dispatch.instructions','Dispatch instructions')}<textarea maxLength={1500} rows={3} value={dispatchInstructions} onChange={e=>setDispatchInstructions(e.target.value)} className="mt-1 w-full rounded border bg-white px-3 py-2 text-sm"/></label><label className="block text-xs">{t('dispatch.dueDate','Optional due date')}<input type="datetime-local" value={dispatchDueAt} onChange={e=>setDispatchDueAt(e.target.value)} className="mt-1 w-full rounded border bg-white px-3 py-2 text-sm"/></label><button type="button" disabled={actionBusy||!selectedTeam?.eligible||(selectedTeam?.requiresZoneConfirmation&&!confirmOutsideZone)||(teamReassignmentRequired&&dispatchReason.trim().length<5)} onClick={confirmDispatch} className="w-full rounded bg-forest-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{t('dispatch.confirm','Confirm dispatch')}</button></>}</div>}
          </section>

          {/* Collector Assignment Card */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('adminReportDetails.assignmentTitle')}
              </h3>
            </div>

            {report.assignedCollector && (
              <div className="mt-3 rounded-md border border-border-subtle bg-surface-muted/60 p-3 text-xs">
                <p className="font-semibold text-charcoal-900">
                  {t('adminReportDetails.assignedTo', { name: report.assignedCollector.fullName })}
                </p>
                <p className="mt-0.5 text-charcoal-500">
                  {report.assignedCollector.email} · {formatDateTime(report.assignedCollector.assignedAt)}
                </p>
              </div>
            )}

            {/* Assignment QR Code (M4) */}
            {report.assignmentQr && (
              <div className="mt-4 rounded-md border border-border-subtle bg-surface-muted/40 p-3.5 text-center">
                <div className="mb-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-charcoal-900">
                  <QrCode className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                  <span>{t('adminReportDetails.qrReferenceTitle')}</span>
                </div>
                {report.assignmentQr.dataUrl && (
                  <img
                    src={report.assignmentQr.dataUrl}
                    alt={t('adminReportDetails.qrAlt', { code: report.assignmentQr.code })}
                    className="mx-auto h-36 w-36 rounded border border-border-subtle bg-white p-1"
                  />
                )}
                <p className="mt-2 font-mono text-xs font-semibold text-brand-700">
                  {report.assignmentQr.code}
                </p>
                <p className="mt-1 text-[11px] text-charcoal-500">
                  {report.assignmentQr.verifiedByCollectorAt
                    ? t('adminReportDetails.qrVerifiedAt', {
                        date: formatDateTime(report.assignmentQr.verifiedByCollectorAt),
                      })
                    : t('adminReportDetails.qrNotVerified')}
                </p>
                <p className="mt-1 text-[10px] text-charcoal-400">
                  {t('adminReportDetails.qrDisclaimer')}
                </p>
              </div>
            )}

            {!isVerified && !isClosed && (
              <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {t('adminReportDetails.verifyBeforeAssign')}
              </p>
            )}

            {canAssign && (
              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="assign-collector"
                    className="block text-xs font-medium text-charcoal-700"
                  >
                    {t('adminReportDetails.selectCollector')}
                  </label>
                  <select
                    id="assign-collector"
                    value={selectedCollectorId}
                    onChange={(e) => setSelectedCollectorId(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-xs text-charcoal-900 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
                  >
                    <option value="">{t('adminReportDetails.chooseCollector')}</option>
                    {collectors.filter((collector)=>collector.eligible && (recommendations?.workers?.find(w=>w.id===collector.id)?.eligible ?? true)).map((collector) => (
                      <option key={collector.id} value={collector.id}>
                        {t('adminReportDetails.collectorOption', {
                          name: collector.fullName,
                          count: collector.activeAssignments,
                          availability: t(
                            `availability.${collector.availability}`,
                            t('availability.available')
                          ),
                        })}
                      </option>
                    ))}
                  </select>
                  {collectors.filter((collector)=>collector.eligible && (recommendations?.workers?.find(w=>w.id===collector.id)?.eligible ?? true)).length===0&&<p className="mt-1 text-xs text-amber-800">{t('workforce.noEligible','No active worker has matching coverage and remaining capacity.')}</p>}
                </div>

                <div>
                  <label
                    htmlFor="assign-reason"
                    className="block text-xs font-medium text-charcoal-700"
                  >
                    {isReassigning
                      ? t('adminReportDetails.reassignmentReasonLabel')
                      : t('adminReportDetails.assignmentNoteLabel')}
                  </label>
                  <input
                    id="assign-reason"
                    type="text"
                    value={assignReason}
                    onChange={(e) => setAssignReason(e.target.value)}
                    placeholder={
                      isReassigning
                        ? t('adminReportDetails.reassignmentReasonPlaceholder')
                        : t('adminReportDetails.assignmentNotePlaceholder')
                    }
                    className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-1.5 text-xs text-charcoal-900"
                  />
                </div>

                <button
                  type="button"
                  disabled={
                    actionBusy ||
                    !selectedCollectorId ||
                    (report.assignedCollector &&
                      Number(selectedCollectorId) === report.assignedCollector.id) ||
                    (isReassigning && assignReason.trim().length < 5)
                  }
                  onClick={() =>
                    runAction(
                      () =>
                        assignAdminReportCollector(report.id, {
                          collectorId: Number(selectedCollectorId),
                          reason: assignReason.trim(),
                        }),
                      () => setAssignReason('')
                    )
                  }
                  className="w-full rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:opacity-60"
                >
                  {isReassigning
                    ? t('adminReportDetails.reassignCollector')
                    : t('adminReportDetails.assignCollector')}
                </button>
              </div>
            )}

            {(report.assignmentHistory || []).length > 0 && (
              <div className="mt-4 border-t border-border-subtle pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-charcoal-400">
                  {t('adminReportDetails.assignmentHistory')}
                </p>
                <ul className="mt-2 space-y-2 text-xs text-charcoal-600">
                  {report.assignmentHistory.map((item) => (
                    <li key={item.id} className="rounded border border-border-subtle px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-charcoal-900">
                          {item.collectorName}
                        </span>
                        <span className="text-[11px] text-charcoal-400">
                          {item.isActive ? t('common.active') : t('common.ended')}
                        </span>
                      </div>
                      {item.reason && (
                        <p className="mt-0.5 text-charcoal-600">
                          {t('adminReportDetails.overrideReasonText', { reason: item.reason })}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-charcoal-400">
                        {t('adminReportDetails.byUserAt', {
                          name: item.assignedByName,
                          date: formatDateTime(item.createdAt),
                        })}
                      </p>
                      {item.proofImagePath && (
                        <div className="mt-2 flex items-start gap-3">
                          <img src={resolveAssetUrl(item.proofImagePath)} alt={t('adminReportDetails.afterAlt', { id: report.id })} className="h-20 w-20 rounded border border-border-subtle object-cover" />
                          <div className="min-w-0 text-[11px] text-charcoal-600">
                            <p className="font-medium text-charcoal-800">{t('adminReportDetails.proofSubmitted')} · {formatDateTime(item.collectedAt)}</p>
                            {item.collectionNotes && <p className="mt-1 whitespace-pre-line">{item.collectionNotes}</p>}
                            {item.resolutionDecision && <p className="mt-1 font-medium">{t(`adminReportDetails.${item.resolutionDecision}`, item.resolutionDecision)}{item.resolutionReason ? ` · ${item.resolutionReason}` : ''}</p>}
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Collection Proof & Resolution Verification (M4) */}
          {(report.collection?.proofImagePath || report.status === 'collected' || report.status === 'resolved') && (
            <section className="rounded-lg border border-border-subtle bg-white p-5">
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('adminReportDetails.proofTitle')}
              </h3>

              <dl className="mt-3 space-y-1.5 text-xs text-charcoal-600">
                <div className="flex justify-between">
                  <dt>{t('adminReportDetails.collectionStarted')}</dt>
                  <dd className="text-charcoal-900">{formatDateTime(report.collection?.startedAt)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('adminReportDetails.proofSubmitted')}</dt>
                  <dd className="text-charcoal-900">{formatDateTime(report.collection?.collectedAt)}</dd>
                </div>
                {report.collection?.resolvedAt && (
                  <div className="flex justify-between">
                    <dt>{t('common.resolved')}</dt>
                    <dd className="font-medium text-brand-700">
                      {formatDateTime(report.collection.resolvedAt)}
                      {report.collection.resolvedByName ? ` (${report.collection.resolvedByName})` : ''}
                    </dd>
                  </div>
                )}
              </dl>

              {report.collection?.proofImagePath && (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-charcoal-500">
                      {t('common.before')}
                    </p>
                    <img
                      src={resolveAssetUrl(report.imagePath)}
                      alt={t('adminReportDetails.beforeAlt', { id: report.id })}
                      className="aspect-square w-full rounded border border-border-subtle object-cover"
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-charcoal-500">
                      {t('common.after')}
                    </p>
                    <img
                      src={resolveAssetUrl(report.collection.proofImagePath)}
                      alt={t('adminReportDetails.afterAlt', { id: report.id })}
                      className="aspect-square w-full rounded border border-border-subtle object-cover"
                    />
                  </div>
                </div>
              )}

              {report.collection?.notes && (
                <div className="mt-3 rounded-md border border-border-subtle bg-surface-muted/50 p-3 text-xs">
                  <p className="font-semibold text-charcoal-700">
                    {t('adminReportDetails.collectorNotes')}
                  </p>
                  <p className="mt-0.5 whitespace-pre-line text-charcoal-600">
                    {report.collection.notes}
                  </p>
                </div>
              )}

              {report.status === 'collected' && (
                <div className="mt-4 space-y-3 border-t border-border-subtle pt-4">
                  <div>
                    <label
                      htmlFor="resolution-notes"
                      className="block text-xs font-medium text-charcoal-700"
                    >
                      {t('adminReportDetails.resolutionNotesLabel')}
                    </label>
                    <input
                      id="resolution-notes"
                      type="text"
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder={t('adminReportDetails.resolutionNotesPlaceholder')}
                      className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-1.5 text-xs text-charcoal-900"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      runAction(
                        () => resolveAdminReport(report.id, resolutionNotes.trim()),
                        () => setResolutionNotes('')
                      )
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{t('adminReportDetails.approveResolve')}</span>
                  </button>

                  {!recollectionOpen ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setRecollectionOpen(true)}
                      className="w-full rounded-md border border-amber-300 bg-white px-4 py-2 text-xs font-medium text-amber-900 hover:bg-amber-50 disabled:opacity-60"
                    >
                      {t('adminReportDetails.requestRecollection')}
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/70 p-3">
                      <label
                        htmlFor="recollection-reason"
                        className="block text-xs font-medium text-amber-900"
                      >
                        {t('adminReportDetails.recollectionReasonLabel')}
                      </label>
                      <textarea
                        id="recollection-reason"
                        rows={2}
                        value={recollectionReason}
                        onChange={(e) => setRecollectionReason(e.target.value)}
                        placeholder={t('adminReportDetails.recollectionReasonPlaceholder')}
                        className="block w-full rounded-md border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-charcoal-900"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={actionBusy || recollectionReason.trim().length < 5}
                          onClick={() =>
                            runAction(
                              () => requestAdminRecollection(report.id, recollectionReason.trim()),
                              () => {
                                setRecollectionOpen(false);
                                setRecollectionReason('');
                              }
                            )
                          }
                          className="rounded-md bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60"
                        >
                          {t('adminReportDetails.sendRequest')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRecollectionOpen(false);
                            setRecollectionReason('');
                          }}
                          className="text-xs font-medium text-charcoal-600 hover:text-charcoal-900"
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {report.status === 'resolved' && report.collection?.resolutionNotes && (
                <div className="mt-3 rounded-md border border-brand-100 bg-brand-50 p-3 text-xs text-brand-800">
                  <p className="font-semibold">
                    {t('adminReportDetails.adminResolutionNotes')}
                  </p>
                  <p className="mt-0.5">{report.collection.resolutionNotes}</p>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
