import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, FileText, Leaf, MapPin, Recycle, ShieldAlert, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ImageDropzone from '../components/reports/ImageDropzone.jsx';
import LocationPickerMap from '../components/reports/LocationPickerMap.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import { FieldLabel, Select, Textarea } from '../components/ui/FormControls.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { ISSUE_CATEGORIES } from '../config/navigation.js';
import { createReport, fetchImageAnalysisInfo } from '../services/api.js';
import { createReportSubmissionId, discardReportDraft, readReportDraft, saveReportDraft } from '../services/reportDrafts.js';
import { getConfirmedReport, validateReportFields } from '../services/reportValidation.js';

const ISSUE_ICONS = {
  overflowing_dustbin: Trash2,
  illegal_dumping: MapPin,
  recyclable_accumulation: Recycle,
  organic_accumulation: Leaf,
  public_littering: Building2,
  hazardous_waste: ShieldAlert,
};

function GuideSection({ number, title, description, children, className = '' }) {
  return <section className={`report-guide-section ${className}`}>
    <header className="report-guide-heading">
      <span aria-hidden="true">{number}</span>
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
    </header>
    <div className="min-w-0">{children}</div>
  </section>;
}

export default function ReportWastePage({
  user,
  onGoToLogin,
  onViewReport,
  onGoToMyReports,
}) {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const submittingRef = useRef(false);

  const [category, setCategory] = useState('');
  const [issueCategory, setIssueCategory] = useState('');
  const [reportedSeverity,setReportedSeverity]=useState('unassessed');
  const [estimatedWeightKg,setEstimatedWeightKg]=useState('');
  const [description, setDescription] = useState('');
  const [district, setDistrict] = useState('');
  const [ward, setWard] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [imageAnalysisInfo, setImageAnalysisInfo] = useState(null);
  const [aiAnalysisConsent, setAiAnalysisConsent] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedReport, setSubmittedReport] = useState(null);
  const [draftLoadedFor, setDraftLoadedFor] = useState(null);
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const [submissionId, setSubmissionId] = useState('');
  const [submissionState, setSubmissionState] = useState('draft');
  const [photoNeedsReselect, setPhotoNeedsReselect] = useState(false);

  const snapshotDraft = useCallback((id = submissionId) => ({
    category, issueCategory, reportedSeverity, estimatedWeightKg, description, district, ward,
    latitude, longitude, aiAnalysisConsent, hasPhoto: Boolean(imageFile || photoNeedsReselect), submissionId: id,
  }), [category, issueCategory, reportedSeverity, estimatedWeightKg, description, district, ward, latitude, longitude, aiAnalysisConsent, imageFile, photoNeedsReselect, submissionId]);
  const handleMapChange = useCallback((lat, lng) => {
    setLatitude(lat);
    setLongitude(lng);
    setFieldErrors((previous) => previous.location ? { ...previous, location: undefined } : previous);
  }, []);

  useEffect(() => {
    if (user?.role !== 'citizen' || user?.id === undefined) return;
    const saved = readReportDraft(user.id);
    setCategory(saved?.category || '');
    setIssueCategory(saved?.issueCategory || '');
    setReportedSeverity(saved?.reportedSeverity || 'unassessed');
    setEstimatedWeightKg(saved?.estimatedWeightKg || '');
    setDescription(saved?.description || '');
    setDistrict(saved?.district || '');
    setWard(saved?.ward || '');
    setLatitude(saved?.latitude ?? null);
    setLongitude(saved?.longitude ?? null);
    setAiAnalysisConsent(Boolean(saved?.aiAnalysisConsent));
    setSubmissionId(saved?.submissionId || '');
    setImageFile(null);
    setPhotoNeedsReselect(Boolean(saved?.hasPhoto));
    setDraftSavedAt(saved?.updatedAt || null);
    setDraftSaveFailed(false);
    setSubmissionState('draft');
    setSubmittedReport(null);
    setDraftLoadedFor(String(user.id));
  }, [user?.id, user?.role]);

  const saveDraftNow = useCallback((id = submissionId) => {
    const ok = saveReportDraft(user?.id, snapshotDraft(id));
    setDraftSaveFailed(!ok);
    if (ok) setDraftSavedAt(new Date().toISOString());
    return ok;
  }, [user?.id, snapshotDraft, submissionId]);

  useEffect(() => {
    if (user?.role !== 'citizen' || user?.id === undefined || draftLoadedFor !== String(user.id) || submittedReport) return undefined;
    const hasContent = Boolean(category || issueCategory || description || district || ward || estimatedWeightKg || latitude !== null || longitude !== null || imageFile || photoNeedsReselect || aiAnalysisConsent);
    if (!hasContent) return undefined;
    const timer = window.setTimeout(() => saveDraftNow(), 200);
    return () => window.clearTimeout(timer);
  }, [user?.id, user?.role, draftLoadedFor, submittedReport, category, issueCategory, reportedSeverity, estimatedWeightKg, description, district, ward, latitude, longitude, aiAnalysisConsent, imageFile, photoNeedsReselect, saveDraftNow]);

  useEffect(() => {
    if (user?.role !== 'citizen') return undefined;
    const controller = new AbortController();
    fetchImageAnalysisInfo(controller.signal).then(setImageAnalysisInfo).catch(() => setImageAnalysisInfo(null));
    return () => controller.abort();
  }, [user?.role]);

  if (!user) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 sm:px-8">
        <Card padding="p-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('reportForm.title')}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-charcoal-500">
            {t('reportForm.signInPrompt')}
          </p>
          <div className="mt-8">
            <Button variant="primary" size="lg" onClick={onGoToLogin}>
              <span>{t('reportForm.signInToContinue')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  if (user.role !== 'citizen') {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 sm:px-8">
        <Card padding="p-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('reportForm.title')}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-charcoal-500">
            {t('reportForm.citizenOnly', { role: t(`roles.${user.role}`, user.role) })}
          </p>
        </Card>
      </section>
    );
  }

  if (draftLoadedFor !== String(user.id)) {
    return <section className="mx-auto max-w-xl px-6 py-20 sm:px-8"><Card padding="p-8"><p role="status" aria-live="polite" className="text-sm text-charcoal-700">{t('reportForm.loadingDraft')}</p></Card></section>;
  }

  if (submittedReport) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 sm:px-8">
        <Card padding="p-8" className="animate-fade-up" role="status" aria-live="polite">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-mint-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('reportForm.successTitle')}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-charcoal-500">
            {t('reportForm.successMessage', {
              id: submittedReport.id,
              category: submittedReport.issueCategory ? t(`issueCategories.${submittedReport.issueCategory}`, submittedReport.issueCategory) : t(`categories.${submittedReport.category}`, submittedReport.category),
            })}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button variant="emerald" onClick={() => onViewReport(submittedReport.id)}>
              <span>{t('common.viewDetails')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="secondary" onClick={onGoToMyReports}>
              {t('reportForm.goToReports')}
            </Button>
            <button
              type="button"
              onClick={() => {
                discardDraft();
              }}
              className="text-sm font-semibold text-emerald-700 underline decoration-mint-200 underline-offset-4 hover:text-forest-900"
            >
              {t('reportForm.submitAnother')}
            </button>
          </div>
        </Card>
      </section>
    );
  }

  const validate = () => {
    const errors = validateReportFields({ issueCategory, description, estimatedWeightKg, imageFile, latitude, longitude }, ISSUE_CATEGORIES);
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setSubmitError(null);
    if (!validate()) {
      setSubmissionState('failed');
      return;
    }

    const currentSubmissionId = submissionId || createReportSubmissionId();
    setSubmissionId(currentSubmissionId);
    saveDraftNow(currentSubmissionId);
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmissionState('submitting');

    try {
      const formData = new FormData();
      formData.append('category', category);
      formData.append('issueCategory', issueCategory);
      formData.append('reportedSeverity', reportedSeverity);
      if(estimatedWeightKg)formData.append('estimatedWeightKg',estimatedWeightKg);
      formData.append('description', description.trim());
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      formData.append('district', district.trim());
      formData.append('ward', ward.trim());
      formData.append('image', imageFile);
      formData.append('aiAnalysisConsent', String(aiAnalysisConsent));
      formData.append('clientSubmissionId', currentSubmissionId);

      const data = await createReport(formData);
      const confirmedReport = getConfirmedReport(data);
      if (!confirmedReport) throw new Error(t('reportForm.errors.noConfirmation'));
      discardReportDraft(user.id);
      setDraftSavedAt(null);
      setPhotoNeedsReselect(false);
      setSubmissionState('submitted');
      setSubmittedReport(confirmedReport);
      addToast(t('reportForm.successTitle'), 'success');
    } catch (error) {
      const msg = !navigator.onLine
        ? t('reportForm.errors.offline')
        : error.status === 400 ? t('reportForm.errors.validation')
          : error.status === 401 ? t('reportForm.errors.session')
            : error.status >= 500 ? t('reportForm.errors.server')
              : t('reportForm.errors.retry');
      setSubmitError(msg);
      setSubmissionState('failed');
      addToast(msg, 'error');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const discardDraft = () => {
    setSubmittedReport(null);
    discardReportDraft(user.id);
    setCategory(''); setIssueCategory(''); setReportedSeverity('unassessed'); setEstimatedWeightKg('');
    setDescription(''); setDistrict(''); setWard(''); setImageFile(null); setLatitude(null); setLongitude(null);
    setAiAnalysisConsent(false); setSubmissionId(''); setPhotoNeedsReselect(false); setDraftSavedAt(null);
    setDraftSaveFailed(false); setSubmitError(null); setFieldErrors({}); setSubmissionState('draft');
  };

  const handleSaveDraft = () => {
    saveDraftNow();
    setSubmissionState('draft');
  };

  const renderError = (errKeyOrMsg) => {
    if (!errKeyOrMsg) return undefined;
    return errKeyOrMsg.startsWith('reportForm.') ? t(errKeyOrMsg) : errKeyOrMsg;
  };

  return (
    <section className="report-page mx-auto max-w-4xl px-4 py-7 sm:px-7 sm:py-11 lg:px-8">
      <p className="citizen-card-kicker"><FileText className="h-4 w-4" aria-hidden="true" />{t('reportForm.guidedEyebrow')}</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-charcoal-900 sm:text-4xl">
        {t('reportForm.title')}
      </h1>
      <p className="mt-2.5 text-base leading-relaxed text-charcoal-500">
        {t('reportForm.subtitle')}
      </p>

      <Card className="report-form-card mt-7" padding="p-4 sm:p-7 lg:p-8">
        <form onSubmit={handleSubmit} noValidate className="space-y-0" aria-busy={isSubmitting}>
          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {submitError}
            </div>
          )}

          <div className="rounded-lg border border-border-subtle bg-surface-muted/60 p-4" aria-live="polite">
            <p className="text-sm font-semibold text-charcoal-900">{t('reportForm.draftTitle')}</p>
            <p className="mt-1 text-xs text-charcoal-600">
              {draftSaveFailed ? t('reportForm.draftSaveFailed') : draftSavedAt ? t('reportForm.draftSavedAt', { time: new Date(draftSavedAt).toLocaleTimeString() }) : t('reportForm.draftNotSubmitted')}
            </p>
            {(photoNeedsReselect || imageFile) && <p className="mt-1 text-xs text-amber-800">{photoNeedsReselect ? t('reportForm.photoReselect') : t('reportForm.photoStoredUntilClose')}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={handleSaveDraft}>{t('reportForm.saveDraft')}</Button>
              <Button type="button" variant="secondary" onClick={discardDraft}>{t('reportForm.discardDraft')}</Button>
            </div>
          </div>
          {submissionState === 'submitting' && <p role="status" aria-live="polite" className="text-sm text-charcoal-700">{t('reportForm.submitting')}</p>}
          {submissionState === 'failed' && <p role="status" aria-live="polite" className="text-sm text-red-800">{t('reportForm.failedState')}</p>}

          <GuideSection number="01" title={t('reportForm.steps.categoryTitle')} description={t('reportForm.steps.categoryHint')}>
            <fieldset className="min-w-0">
              <legend className="sr-only">{t('reportForm.categoryLabel')}</legend>
              <div className="report-category-grid">
                {ISSUE_CATEGORIES.map((item) => {
                  const Icon = ISSUE_ICONS[item.id] || MapPin;
                  return <label key={item.id} className="report-category-choice">
                    <input type="radio" name="issueCategory" value={item.id} checked={issueCategory === item.id} aria-invalid={Boolean(fieldErrors.category)} aria-describedby={fieldErrors.category ? 'report-category-error' : undefined} onChange={() => {
                      setIssueCategory(item.id);
                      setCategory(item.base);
                      if (fieldErrors.category) setFieldErrors((previous) => ({ ...previous, category: undefined }));
                    }} />
                    <span className="report-category-card-body"><span className="report-category-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span><span className="min-w-0"><b>{t(`issueCategories.${item.id}`, item.label)}</b><small>{t(`reportForm.categoryDescriptions.${item.id}`)}</small></span></span>
                  </label>;
                })}
              </div>
            </fieldset>
            {fieldErrors.category && (
              <p id="report-category-error" role="alert" className="mt-1.5 text-sm text-red-800">{renderError(fieldErrors.category)}</p>
            )}
          </GuideSection>

          <GuideSection number="02" title={t('reportForm.steps.detailsTitle')} description={t('reportForm.steps.detailsHint')}>
            <div className="grid gap-4 sm:grid-cols-2"><div><FieldLabel htmlFor="report-severity">{t('reportForm.severityLabel','Reported severity')}</FieldLabel><Select id="report-severity" value={reportedSeverity} onChange={e=>setReportedSeverity(e.target.value)} className="mt-1.5"><option value="unassessed">{t('reportForm.severity.unknown','Not sure')}</option><option value="low">{t('reportForm.severity.low','Low')}</option><option value="moderate">{t('reportForm.severity.moderate','Moderate')}</option><option value="high">{t('reportForm.severity.high','High')}</option><option value="severe">{t('reportForm.severity.severe','Severe')}</option></Select></div><div><label htmlFor="estimated-waste-kg" className="block text-sm font-medium text-charcoal-700">{t('reportForm.estimatedQuantity','Estimated waste quantity (optional)')}<input id="estimated-waste-kg" type="number" min="0" max="100000" step="1" value={estimatedWeightKg} onChange={e=>{setEstimatedWeightKg(e.target.value);setFieldErrors((previous)=>previous.estimatedWeight?{...previous,estimatedWeight:undefined}:previous)}} placeholder={t('reportForm.estimatedQuantityHint','Approximate kilograms')} aria-invalid={Boolean(fieldErrors.estimatedWeight)} aria-describedby={fieldErrors.estimatedWeight ? 'report-estimated-weight-error' : undefined} className="mt-1.5 block min-h-11 w-full rounded-md border border-border-default bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"/></label>{fieldErrors.estimatedWeight&&<p id="report-estimated-weight-error" role="alert" className="mt-1 text-sm text-status-error">{renderError(fieldErrors.estimatedWeight)}</p>}</div></div>

            <div className="mt-5">
            <FieldLabel htmlFor="report-description">{t('reportForm.descriptionLabel')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></FieldLabel>
            <Textarea
              id="report-description"
              rows={4}
              maxLength={1000}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (fieldErrors.description) {
                  setFieldErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              placeholder={t('reportForm.descriptionPlaceholder')}
              className="mt-1.5"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? 'report-description-error' : 'report-description-hint'}
            />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {fieldErrors.description ? (
                <p id="report-description-error" role="alert" className="text-sm text-red-800">{renderError(fieldErrors.description)}</p>
              ) : (
                <span id="report-description-hint" className="text-xs text-charcoal-500">
                  {t('reportForm.descriptionHint')}
                </span>
              )}
              <span className="text-xs text-charcoal-400">{description.length}/1000</span>
            </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label htmlFor="report-district" className="block text-sm font-medium text-charcoal-700">{t('reportForm.districtLabel','District (optional)')}<input id="report-district" value={district} onChange={e=>setDistrict(e.target.value)} className="mt-1.5 block min-h-11 w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700" /></label>
            <label htmlFor="report-ward" className="block text-sm font-medium text-charcoal-700">{t('reportForm.wardLabel','Ward (optional)')}<input id="report-ward" value={ward} onChange={e=>setWard(e.target.value)} className="mt-1.5 block min-h-11 w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700" /></label>
            </div>
          </GuideSection>

          <GuideSection number="03" title={t('reportForm.steps.photoTitle')} description={t('reportForm.steps.photoHint')}>
            <p id="report-photo-label" className="mb-1.5 block text-sm font-medium text-charcoal-900">{t('reportForm.photoLabel')} <span aria-hidden="true" className="text-status-error">*</span><span className="sr-only">{t('common.required')}</span></p>
            <ImageDropzone
              file={imageFile}
              onChange={(file) => {
                setImageFile(file);
                if (file) setPhotoNeedsReselect(false);
                if (file && fieldErrors.image) {
                  setFieldErrors((prev) => ({ ...prev, image: undefined }));
                }
              }}
              error={renderError(fieldErrors.image)}
              describedBy="report-photo-label"
              onError={(msg) => setFieldErrors((prev) => ({ ...prev, image: msg }))}
            />
          </GuideSection>

          {imageAnalysisInfo?.providerAvailable && (
            <label className="flex items-start gap-3 rounded-card border border-border-subtle bg-surface-muted/60 p-4 text-sm text-charcoal-700">
              <input type="checkbox" checked={aiAnalysisConsent} onChange={(event) => setAiAnalysisConsent(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-700" />
              <span><span className="font-medium text-charcoal-900">{t('imageReview.consentTitle')}</span><span className="mt-1 block text-xs leading-relaxed text-charcoal-500">{t('imageReview.consentNotice', { provider: imageAnalysisInfo.providerName })}</span></span>
            </label>
          )}

          <GuideSection number="04" title={t('reportForm.steps.locationTitle')} description={t('reportForm.steps.locationHint')}>
          <div role="group" aria-label={t('reportForm.locationLabel')} aria-describedby={fieldErrors.location ? 'report-location-error' : undefined}>
            <span className="mb-1.5 block text-sm font-medium text-charcoal-900">
              {t('reportForm.locationLabel')}
            </span>
            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              onChange={handleMapChange}
              error={renderError(fieldErrors.location)}
              errorId="report-location-error"
            />
          </div>
          </GuideSection>

          <GuideSection number="05" title={t('reportForm.steps.reviewTitle')} description={t('reportForm.steps.reviewHint')} className="report-review-section">
            <div className="report-review-summary">
              <div><span>{t('reportForm.categoryLabel')}</span><strong>{issueCategory ? t(`issueCategories.${issueCategory}`, issueCategory) : t('reportForm.categoryPlaceholder')}</strong></div>
              <div><span>{t('reportForm.descriptionLabel')}</span><strong>{description.trim() || '—'}</strong></div>
              <div><span>{t('reportForm.locationLabel')}</span><strong>{latitude !== null && longitude !== null ? `${Number(latitude).toFixed(6)}, ${Number(longitude).toFixed(6)}` : t('locationPicker.noLocation')}</strong></div>
              {estimatedWeightKg && <div><span>{t('reportForm.estimatedQuantity','Estimated waste quantity (optional)')}</span><strong>{estimatedWeightKg} kg · {t('reportForm.estimatedQuantityHint','Approximate kilograms')}</strong></div>}
              <div><span>{t('reportForm.photoLabel')}</span><strong>{imageFile ? imageFile.name : photoNeedsReselect ? t('reportForm.photoReselect') : t('reportForm.noPhoto')}</strong></div>
            </div>
            <Button
              type="submit"
              variant="emerald"
              size="lg"
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? t('reportForm.submitting') : submissionState === 'failed' ? t('reportForm.retrySubmit') : t('reportForm.submit')}
            </Button>
          </GuideSection>
        </form>
      </Card>
    </section>
  );
}
