import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  MapPin,
  Play,
  QrCode,
} from 'lucide-react';
import ImageDropzone from '../../components/reports/ImageDropzone.jsx';
import { ReportLocationMap } from '../../components/reports/LocationPickerMap.jsx';
import StatusTimeline from '../../components/reports/StatusTimeline.jsx';
import {
  formatPriorityLabel,
  formatReportStatus,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../../config/navigation.js';
import {
  fetchCollectorTaskById,
  resolveAssetUrl,
  startCollectorTask,
  submitCollectorProof,
  markCollectorTaskBlocked,
  reportCollectorOperationalIssue,
  verifyCollectorReference,
  respondCollectorDispatch,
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

export default function CollectorTaskDetailsPage({ reportId, onBack }) {
  const { t } = useTranslation();
  const [task, setTask] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // QR / Reference verification state
  const [referenceInput, setReferenceInput] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerMessage, setScannerMessage] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanRafRef = useRef(null);

  // Collection proof state
  const [proofFile, setProofFile] = useState(null);
  const [proofError, setProofError] = useState(null);
  const [collectionNotes, setCollectionNotes] = useState('');
  const [partialCollection, setPartialCollection] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');

  const stopScanner = useCallback(() => {
    if (scanRafRef.current) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setScannerActive(false);
  }, []);

  useEffect(() => () => stopScanner(), [stopScanner]);

  const loadTask = useCallback(
    async (signal) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetchCollectorTaskById(reportId, signal);
        setTask(res.task);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || t('collectorTask.loadError'));
      } finally {
        setIsLoading(false);
      }
    },
    [reportId, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadTask(controller.signal);
    return () => controller.abort();
  }, [loadTask]);

  const runAction = async (fn, onAfter) => {
    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fn();
      if (res?.task) setTask(res.task);
      setActionSuccess(res?.message || t('common.actionCompleted'));
      if (onAfter) onAfter();
    } catch (err) {
      setActionError(err.message || t('common.actionFailed'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleStartQrScanner = async () => {
    setScannerMessage(null);
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      setScannerMessage(t('collectorTask.cameraUnavailable'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScannerActive(true);

      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);

      const scanFrame = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const scanned = codes[0].rawValue.trim();
            setReferenceInput(scanned);
            stopScanner();
            setScannerMessage(t('collectorTask.scannedReference', { code: scanned }));
            return;
          }
        } catch {
          // Keep scanning frames
        }
        scanRafRef.current = requestAnimationFrame(scanFrame);
      };

      scanRafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopScanner();
      setScannerMessage(t('collectorTask.cameraDenied'));
    }
  };

  const handleSubmitProof = async () => {
    if (!proofFile) {
      setProofError(t('collectorTask.proofPhotoRequired'));
      return;
    }
    setProofError(null);
    const formData = new FormData();
    formData.append('proofImage', proofFile);
    if (collectionNotes.trim()) {
      formData.append('notes', collectionNotes.trim());
    }
    if (partialCollection) { formData.append('outcome', 'partial'); formData.append('reason', exceptionReason.trim()); }
    await runAction(
      () => submitCollectorProof(reportId, formData),
      () => {
        setProofFile(null);
        setCollectionNotes('');
      }
    );
  };

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-charcoal-500">
        {t('collectorTask.loading')}
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-charcoal-500 hover:text-charcoal-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('collector.backToMyTasks')}</span>
        </button>
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error || t('collectorTask.notFound')}
        </div>
      </div>
    );
  }

  const isAssigned = task.status === 'assigned';
  const hasStarted = Boolean(task.collectionStartedAt);
  const isCollected = task.status === 'collected';
  const isResolved = task.status === 'resolved';

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-charcoal-500 transition-colors hover:text-charcoal-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('collector.backToMyTasks')}</span>
      </button>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-charcoal-500">
            {t('collectorTask.title', { id: task.id })}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-charcoal-900">
            {task.issueCategory ? t(`issueCategories.${task.issueCategory}`, task.issueCategory) : t(`categories.${task.category}`, task.category)}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-charcoal-400" aria-hidden="true" />
              {t('collectorTask.assignedOn', { date: formatDateTime(task.assignedAt) })}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${getPriorityBadgeClasses(
              task.priorityLevel
            )}`}
          >
            {t(`priority.${task.priorityLevel}`, formatPriorityLabel(task.priorityLevel))} ({task.priorityScore}/100)
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${getStatusBadgeClasses(
              task.status
            )}`}
          >
            {t(`status.${task.status}`, formatReportStatus(task.status))}
          </span>
        </div>
      </div>

      {task.recollectionReason && isAssigned && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t('collectorTask.recollectionAlert')}</p>
            <p className="mt-0.5 text-xs">{task.recollectionReason}</p>
          </div>
        </div>
      )}

      {task.acceptanceStatus==='pending'&&<section className="rounded-lg border-2 border-amber-300 bg-amber-50 p-4"><h3 className="font-semibold text-amber-950">{t('dispatch.acceptancePending','This team dispatch is waiting for acceptance.')}</h3><p className="mt-1 text-xs text-amber-900">{task.teamName} · {task.organizationName}{task.instructions?` · ${task.instructions}`:''}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={actionBusy} onClick={()=>runAction(()=>respondCollectorDispatch(reportId,'accepted'),()=>loadTask())} className="rounded bg-forest-900 px-4 py-2 text-sm font-semibold text-white">{t('dispatch.accept','Accept assignment')}</button><button type="button" disabled={actionBusy} onClick={()=>{const reason=window.prompt(t('dispatch.declineReasonPrompt','Why are you declining this task?'))||'';if(reason.trim().length>=5)runAction(()=>respondCollectorDispatch(reportId,'declined',reason),()=>onBack());}} className="rounded border border-amber-800 px-4 py-2 text-sm font-semibold text-amber-950">{t('dispatch.decline','Decline with reason')}</button></div></section>}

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

      {/* Status Timeline */}
      <div className="rounded-lg border border-border-subtle bg-surface-muted/60 px-6 py-6">
        <h3 className="mb-5 text-sm font-semibold text-charcoal-900">
          {t('collectorTask.collectionProgress')}
        </h3>
        <StatusTimeline currentStatus={task.status} />
        {(task.statusHistory || []).slice(0, 6).map((event) => <p key={event.id} className="mt-3 text-xs text-charcoal-500"><span className="font-semibold text-charcoal-800">{t(`actionLabels.${event.action}`, event.action.replaceAll('_', ' '))}</span> · {event.performedByName} · {formatDateTime(event.createdAt)}{event.note ? ` · ${event.note}` : ''}</p>)}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Report evidence & map */}
        <div className="space-y-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold text-charcoal-700">
                {t('collectorTask.beforePhoto')}
              </p>
              <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-muted">
                <img
                  src={resolveAssetUrl(task.imagePath)}
                  alt={t('collectorTask.beforeAlt', { id: task.id })}
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>

            {task.proofImagePath && (
              <div>
                <p className="mb-2 text-xs font-semibold text-charcoal-700">
                  {t('collectorTask.afterPhoto')}
                </p>
                <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-muted">
                  <img
                    src={resolveAssetUrl(task.proofImagePath)}
                    alt={t('collectorTask.afterAlt', { id: task.id })}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              </div>
            )}
          </div>

          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('collectorTask.issueDescription')}
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-charcoal-700">
              {task.description}
            </p>
            {task.instructions && (
              <div className="mt-3 rounded-md border border-brand-100 bg-brand-50 p-3 text-xs text-brand-800">
                <p className="font-semibold">{t('collectorTask.instructions', 'Collection instructions')}</p>
                <p className="mt-1 whitespace-pre-line">{task.instructions}</p>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('collectorTask.location')}
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-charcoal-500">
                <MapPin className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                {Number(task.latitude).toFixed(6)}, {Number(task.longitude).toFixed(6)}
              </span>
            </div>
            {task.address && <p className="mb-3 text-xs text-charcoal-600">{task.address}</p>}
            <ReportLocationMap latitude={task.latitude} longitude={task.longitude} />
          </section>
        </div>

        {/* Right: Workflow actions */}
        <div className="space-y-6 lg:col-span-5">
          {/* Step 1: QR / Manual Assignment Verification */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-charcoal-900">
                {t('collectorTask.qrTitle')}
              </h3>
            </div>
            <p className="mt-1.5 text-xs text-charcoal-500">
              {t('collectorTask.qrHint')}
            </p>

            {task.assignmentVerifiedAt ? (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-brand-100 bg-brand-50 px-3 py-2.5 text-xs text-brand-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{t('collectorTask.verified')}</p>
                  <p className="mt-0.5">{formatDateTime(task.assignmentVerifiedAt)}</p>
                </div>
              </div>
            ) : isAssigned ? (
              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  onClick={scannerActive ? stopScanner : handleStartQrScanner}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border-default bg-white px-3 py-2 text-xs font-medium text-brand-700 hover:border-brand-700 hover:bg-brand-50"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {scannerActive
                      ? t('collectorTask.stopCamera')
                      : t('collectorTask.scanCamera')}
                  </span>
                </button>

                {scannerActive && (
                  <div className="overflow-hidden rounded-md border border-border-default bg-charcoal-900">
                    <video ref={videoRef} className="aspect-video w-full object-cover" muted />
                  </div>
                )}

                {scannerMessage && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {scannerMessage}
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={referenceInput}
                    onChange={(e) => setReferenceInput(e.target.value)}
                    placeholder={t('collectorTask.referencePlaceholder')}
                    className="block flex-1 rounded-md border border-border-default bg-white px-3 py-2 text-xs text-charcoal-900 uppercase placeholder:normal-case focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
                  />
                  <button
                    type="button"
                    disabled={actionBusy || !referenceInput.trim()}
                    onClick={() =>
                      runAction(
                        () => verifyCollectorReference(reportId, referenceInput.trim()),
                        () => setReferenceInput('')
                      )
                    }
                    className="rounded-md bg-brand-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-800 disabled:opacity-60"
                  >
                    {t('collectorTask.verify')}
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-charcoal-500">
                {t('collectorTask.notVerifiedDuringAssignment')}
              </p>
            )}
          </section>

          {/* Step 2 & 3: Start Collection & Upload Proof */}
          <section className="rounded-lg border border-border-subtle bg-white p-5">
            <h3 className="text-sm font-semibold text-charcoal-900">
              {t('collectorTask.executionTitle')}
            </h3>

            <dl className="mt-3 space-y-1.5 text-xs text-charcoal-600">
              <div className="flex justify-between">
                <dt>{t('collectorTask.started')}</dt>
                <dd className="text-charcoal-900">{formatDateTime(task.collectionStartedAt)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>{t('collectorTask.collected')}</dt>
                <dd className="text-charcoal-900">{formatDateTime(task.collectedAt)}</dd>
              </div>
              {task.resolvedAt && (
                <div className="flex justify-between">
                  <dt>{t('collectorTask.resolved')}</dt>
                  <dd className="font-medium text-brand-700">{formatDateTime(task.resolvedAt)}</dd>
                </div>
              )}
            </dl>

            {isAssigned && !hasStarted && (
              <div className="mt-4 border-t border-border-subtle pt-4">
                <button
                  type="button"
                  disabled={actionBusy || !task.assignmentVerifiedAt}
                  onClick={() => runAction(() => startCollectorTask(reportId))}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-brand-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{t('collectorTask.startCollection')}</span>
                </button>
                {!task.assignmentVerifiedAt && <p className="mt-2 text-xs text-charcoal-500">{t('collectorTask.verifyBeforeStart', 'Verify the assignment QR or reference before starting collection.')}</p>}
              </div>
            )}

            {isAssigned && hasStarted && (
              <div className="mt-4 space-y-4 border-t border-border-subtle pt-4">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-charcoal-900">
                    {t('collectorTask.proofPhotoLabel')}
                  </span>
                  <ImageDropzone
                    file={proofFile}
                    onChange={(file) => {
                      setProofFile(file);
                      if (file) setProofError(null);
                    }}
                    error={proofError}
                    onError={setProofError}
                  />
                </div>

                <div>
                  <label
                    htmlFor="collection-notes"
                    className="block text-xs font-medium text-charcoal-900"
                  >
                    {t('collectorTask.notesLabel')}
                  </label>
                  <textarea
                    id="collection-notes"
                    rows={3}
                    maxLength={1000}
                    value={collectionNotes}
                    onChange={(e) => setCollectionNotes(e.target.value)}
                    placeholder={t('collectorTask.notesPlaceholder')}
                    className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-xs text-charcoal-900 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
                  />
                </div>

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleSubmitProof}
                  className="w-full rounded-md bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                >
                  {actionBusy
                    ? t('collectorTask.submittingProof')
                    : t('collectorTask.submitProof')}
                </button>
                <label className="mt-3 flex items-center gap-2 text-xs text-charcoal-700"><input type="checkbox" checked={partialCollection} onChange={(e) => setPartialCollection(e.target.checked)} />{t('collectorTask.partialCollection', 'Some waste remains')}</label>
                {partialCollection && <textarea value={exceptionReason} onChange={(e) => setExceptionReason(e.target.value)} minLength={5} maxLength={500} placeholder={t('collectorTask.partialReason', 'Explain why collection is partial (required)')} className="mt-2 block w-full rounded-md border border-border-default px-3 py-2 text-xs" />}
                <button type="button" disabled={actionBusy} onClick={() => { const reason = window.prompt(t('collectorTask.blockedReasonPrompt', 'Why is collection blocked?')) || ''; if (reason.trim().length >= 5) runAction(() => markCollectorTaskBlocked(reportId, reason.trim()), () => loadTask()); }} className="mt-3 min-h-10 w-full rounded-md border border-amber-700 px-4 py-2 text-sm font-medium text-amber-900 disabled:opacity-60">{t('collectorTask.markBlocked', 'Report blocked collection')}</button>
                <button type="button" disabled={actionBusy} onClick={() => { const reason = window.prompt(t('workforce.operationalIssueReason', 'Explain the delay or vehicle issue')) || ''; if (reason.trim().length >= 5) runAction(() => reportCollectorOperationalIssue(reportId, 'delay', reason.trim()), () => loadTask()); }} className="min-h-10 w-full rounded-md border border-border-default px-4 py-2 text-sm font-medium text-charcoal-700 disabled:opacity-60">{t('workforce.delay', 'Report a delay')}</button>
                <button type="button" disabled={actionBusy} onClick={() => { const reason = window.prompt(t('workforce.operationalIssueReason', 'Explain the delay or vehicle issue')) || ''; if (reason.trim().length >= 5) runAction(() => reportCollectorOperationalIssue(reportId, 'vehicle_unavailable', reason.trim()), () => loadTask()); }} className="min-h-10 w-full rounded-md border border-border-default px-4 py-2 text-sm font-medium text-charcoal-700 disabled:opacity-60">{t('workforce.vehicleUnavailable', 'Vehicle unavailable')}</button>
              </div>
            )}

            {isCollected && (
              <p className="mt-4 rounded-md border border-brand-100 bg-brand-50 px-3 py-2.5 text-xs text-brand-800">
                {t('collectorTask.awaitingAdmin')}
              </p>
            )}

            {isResolved && (
              <p className="mt-4 rounded-md border border-brand-100 bg-brand-50 px-3 py-2.5 text-xs font-medium text-brand-800">
                {t('collectorTask.resolvedBanner')}
              </p>
            )}

            {task.collectionNotes && (isCollected || isResolved) && (
              <div className="mt-4 border-t border-border-subtle pt-3 text-xs">
                <p className="font-semibold text-charcoal-700">
                  {t('collectorTask.submittedNotes')}
                </p>
                <p className="mt-1 whitespace-pre-line text-charcoal-600">{task.collectionNotes}</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
