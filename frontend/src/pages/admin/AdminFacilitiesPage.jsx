import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, PowerOff } from 'lucide-react';
import { WASTE_CATEGORIES } from '../../config/navigation.js';
import { TNPCB_ZONES, TN_DISTRICTS } from '../../config/tnRegions.js';
import {
  createAdminFacility,
  deactivateAdminFacility,
  fetchAdminFacilities,
  fetchFacilityOperations,
  recordFacilityReceipt,
  updateAdminFacility,
} from '../../services/api.js';

const TYPE_VALUES = [
  'recycling_center',
  'compost_hub',
  'drop_off_point',
  'transfer_station',
  'landfill',
];

const STATUS_VALUES = ['operational', 'maintenance', 'closed'];
const FACILITY_TYPES = ['resource_recovery_centre','recycling_centre','e_waste_collection_centre','composting_centre','drop_off_point','transfer_station','landfill','recycler_listing'];
const FACILITY_MATERIALS = [...WASTE_CATEGORIES, 'Paper and Cardboard', 'Battery Waste', 'Used Oil'];

const EMPTY_FORM = {
  name: '',
  type: 'recycling_center',
  address: '',
  latitude: '',
  longitude: '',
  openingHours: '',
  status: 'operational',
  acceptedMaterials: ['Plastic Waste'],
  state: 'Tamil Nadu', district: '', city: '', facilityType: 'recycling_centre',
  publicDropoff: false, verificationStatus: 'unverified', approvalStatus: 'pending', sourceUrl: '', contactInfo: '',
  lastVerifiedAt: '',
  isActive: true,
  openingDays: '', temporaryClosureReason: '', expectedReopeningAt: '', capacityKg: '', capacityAvailableKg: '',
};

const STATUS_CLASSES = {
  operational: 'bg-brand-50 text-brand-700 ring-brand-100',
  maintenance: 'bg-amber-50 text-amber-800 ring-amber-200',
  closed: 'bg-red-50 text-red-800 ring-red-200',
};

export default function AdminFacilitiesPage() {
  const { t } = useTranslation();
  const [sites, setSites] = useState([]);
  const [pendingReceipts, setPendingReceipts] = useState([]);
  const [receiptFacility, setReceiptFacility] = useState({});
  const [receiptReason, setReceiptReason] = useState({});
  const [receiptWeight, setReceiptWeight] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [formError, setFormError] = useState(null);

  const loadSites = useCallback(async (signal) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAdminFacilities(signal);
      setSites(res.facilities || []);
      const operations = await fetchFacilityOperations(signal);
      setPendingReceipts(operations.pendingReceipts || []);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || t('adminFacilities.loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    loadSites(controller.signal);
    return () => controller.abort();
  }, [loadSites]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFeedback(null);
    setFormOpen(true);
  };

  const openEdit = (site) => {
    setEditingId(site.id);
    setForm({
      name: site.name,
      type: site.type,
      address: site.address,
      latitude: String(site.latitude ?? ''),
      longitude: String(site.longitude ?? ''),
      openingHours: site.openingHours,
      status: site.status,
      acceptedMaterials: site.acceptedMaterials || [],
      state: site.state || '', district: site.district || '', city: site.city || '', facilityType: site.facilityType || 'recycling_centre',
      publicDropoff: Boolean(site.publicDropoff), verificationStatus: site.verificationStatus || 'unverified',
      approvalStatus: site.approvalStatus || 'pending',
      sourceUrl: site.sourceUrl || '', contactInfo: site.contactInfo || '',
      lastVerifiedAt: site.lastVerifiedAt ? site.lastVerifiedAt.slice(0,10) : '',
      isActive: site.isActive,
      openingDays: site.openingDays || '', temporaryClosureReason: site.temporaryClosureReason || '', expectedReopeningAt: site.expectedReopeningAt ? site.expectedReopeningAt.slice(0,10) : '', capacityKg: site.capacityKg ?? '', capacityAvailableKg: site.capacityAvailableKg ?? '',
    });
    setFormError(null);
    setFeedback(null);
    setFormOpen(true);
  };

  const toggleMaterial = (material) => {
    setForm((prev) => {
      const exists = prev.acceptedMaterials.includes(material);
      return {
        ...prev,
        acceptedMaterials: exists
          ? prev.acceptedMaterials.filter((m) => m !== material)
          : [...prev.acceptedMaterials, material],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    setFeedback(null);
    try {
      const payload = {
        ...form,
        latitude: form.latitude === '' ? null : Number(form.latitude),
        longitude: form.longitude === '' ? null : Number(form.longitude),
        capacityKg: form.capacityKg === '' ? null : Number(form.capacityKg),
        capacityAvailableKg: form.capacityAvailableKg === '' ? null : Number(form.capacityAvailableKg),
      };
      if (editingId) {
        await updateAdminFacility(editingId, payload);
        setFeedback(t('adminFacilities.updated'));
      } else {
        await createAdminFacility(payload);
        setFeedback(t('adminFacilities.created'));
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadSites();
    } catch (err) {
      setFormError(err.message || t('adminFacilities.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (site) => {
    setFeedback(null);
    setError(null);
    try {
      await deactivateAdminFacility(site.id);
      setFeedback(t('adminFacilities.deactivated', { name: site.name }));
      await loadSites();
    } catch (err) {
      setError(err.message || t('adminFacilities.deactivateError'));
    }
  };

  const confirmReceipt = async (reportId, action) => {
    const facilityId = Number(receiptFacility[reportId]);
    if (!facilityId) return;
    try {
      await recordFacilityReceipt(reportId, { facilityId, action, ...(action === 'reject' ? { reason: receiptReason[reportId] || '' } : {}), ...(action === 'receive' && receiptWeight[reportId] !== '' && receiptWeight[reportId] !== undefined ? { actualWeightKg: Number(receiptWeight[reportId]) } : {}) });
      setFeedback(t('facilities.receiptSaved', 'Facility receipt updated.'));
      await loadSites();
    } catch (err) { setError(err.message || t('facilities.receiptSaveError', 'Could not update facility receipt.')); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-charcoal-900">
            {t('adminFacilities.title')}
          </h2>
          <p className="mt-1 text-sm text-charcoal-500">
            {t('adminFacilities.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{t('adminFacilities.addSite')}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-md border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-700"
        >
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <section className="rounded-lg border border-border-subtle bg-white p-4">
        <h3 className="font-semibold text-charcoal-900">{t('facilities.pendingReceiptConfirmations', 'Pending receipt confirmations')}</h3>
        {pendingReceipts.length === 0 ? <p className="mt-2 text-sm text-charcoal-500">{t('facilities.noPendingReceipts', 'No pending facility receipts.')}</p> : <div className="mt-3 space-y-3">{pendingReceipts.map((item)=><div key={item.assignment_id} className="grid gap-2 rounded-md border border-border-subtle p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto_auto] sm:items-center"><p className="text-sm text-charcoal-800">{t('adminReports.report', 'Report')} #{item.report_id} · {t(`categories.${item.category}`, item.category)}</p><select aria-label={t('facilities.receivingFacility', 'Receiving facility')} value={receiptFacility[item.report_id] || ''} onChange={(e)=>setReceiptFacility((p)=>({...p,[item.report_id]:e.target.value}))} className="rounded-md border border-border-default bg-white px-2 py-2 text-xs"><option value="">{t('facilities.selectFacility', 'Select facility')}</option>{sites.map((site)=><option key={site.id} value={site.id}>{site.name}{site.isActive && site.status === 'operational' ? '' : ` · ${site.status}`}</option>)}</select><input type="number" min="0" step="any" value={receiptWeight[item.report_id] || ''} onChange={(e)=>setReceiptWeight((p)=>({...p,[item.report_id]:e.target.value}))} placeholder={t('facilities.measuredWeightOptional', 'Measured kg (optional)')} className="rounded-md border border-border-default px-2 py-2 text-xs"/><input value={receiptReason[item.report_id] || ''} onChange={(e)=>setReceiptReason((p)=>({...p,[item.report_id]:e.target.value}))} placeholder={t('facilities.rejectionReason', 'Rejection reason')} className="rounded-md border border-border-default px-2 py-2 text-xs"/><button type="button" onClick={()=>confirmReceipt(item.report_id,'receive')} disabled={!receiptFacility[item.report_id]} className="rounded bg-brand-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{t('facilities.confirmReceived', 'Confirm received')}</button><button type="button" onClick={()=>confirmReceipt(item.report_id,'reject')} disabled={!receiptFacility[item.report_id] || (receiptReason[item.report_id] || '').trim().length<5} className="rounded border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50">{t('facilities.rejectReceipt', 'Reject')}</button></div>)}</div>}
      </section>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-border-default bg-surface-muted/60 p-5"
        >
          <h3 className="text-sm font-semibold text-charcoal-900">
            {editingId ? t('adminFacilities.editSite') : t('adminFacilities.newSite')}
          </h3>

          {formError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="site-name" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.siteName')}
              </label>
              <input
                id="site-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              />
            </div>

            <div>
              <label htmlFor="site-type" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.siteType')}
              </label>
              <select
                id="site-type"
                value={form.type}
                onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              >
                {TYPE_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {t(`facilities.types.${val}`, val)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="site-address" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.address')}
              </label>
              <input
                id="site-address"
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              />
            </div>

            <div><label htmlFor="site-district" className="block text-xs font-medium text-charcoal-700">{t('facilities.districtFilter')}</label><select id="site-district" value={form.district} onChange={(e)=>setForm((p)=>({...p,district:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"><option value="">{t('common.none')}</option>{TN_DISTRICTS.map((d)=><option key={d} value={d}>{d}</option>)}</select></div>
            <div><label htmlFor="site-city" className="block text-xs font-medium text-charcoal-700">{t('facilities.city')}</label><input id="site-city" value={form.city} onChange={(e)=>setForm((p)=>({...p,city:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900" /></div>
            <div><label htmlFor="site-zone" className="block text-xs font-medium text-charcoal-700">{t('facilities.tnpcbRecyclerZone')}</label><input id="site-zone" value={form.district ? (Object.entries(TNPCB_ZONES).find(([,ds])=>ds.includes(form.district))?.[0] || '') : ''} readOnly className="mt-1 block w-full rounded-md border border-border-default bg-surface-muted px-3 py-2 text-sm text-charcoal-700" /></div>
            <div><label htmlFor="site-facility-type" className="block text-xs font-medium text-charcoal-700">{t('facilities.facilityType')}</label><select id="site-facility-type" value={form.facilityType} onChange={(e)=>setForm((p)=>({...p,facilityType:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900">{FACILITY_TYPES.map((v)=><option key={v} value={v}>{t(`facilities.facilityTypes.${v}`,v)}</option>)}</select></div>
            <div><label htmlFor="site-verification" className="block text-xs font-medium text-charcoal-700">{t('facilities.verification')}</label><select id="site-verification" value={form.verificationStatus} onChange={(e)=>setForm((p)=>({...p,verificationStatus:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"><option value="unverified">{t('facilities.unverified')}</option><option value="directory_listed">{t('facilities.directoryListed')}</option><option value="verified">{t('facilities.verified')}</option><option value="rejected">{t('facilities.rejected')}</option></select></div>
            <div><label htmlFor="site-approval" className="block text-xs font-medium text-charcoal-700">{t('adminFacilities.approvalStatus')}</label><select id="site-approval" value={form.approvalStatus} onChange={(e)=>setForm((p)=>({...p,approvalStatus:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"><option value="pending">{t('adminFacilities.approval.pending')}</option><option value="approved">{t('adminFacilities.approval.approved')}</option><option value="rejected">{t('adminFacilities.approval.rejected')}</option></select></div>
            <div className="sm:col-span-2"><label className="flex items-center gap-2 text-xs font-medium text-charcoal-700"><input type="checkbox" checked={form.publicDropoff} onChange={(e)=>setForm((p)=>({...p,publicDropoff:e.target.checked}))}/>{t('facilities.confirmPublicAccess')}</label><p className="mt-1 text-[11px] text-charcoal-500">{t('facilities.publicAccessAdminHint')}</p></div>
            <div className="sm:col-span-2"><label className="flex items-center gap-2 text-xs font-medium text-charcoal-700"><input type="checkbox" checked={form.isActive} onChange={(e)=>setForm((p)=>({...p,isActive:e.target.checked}))}/>{t('common.active')}</label></div>
            <div className="sm:col-span-2"><label htmlFor="site-source" className="block text-xs font-medium text-charcoal-700">{t('facilities.sourceUrl')}</label><input id="site-source" type="url" value={form.sourceUrl} onChange={(e)=>setForm((p)=>({...p,sourceUrl:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"/></div>
            <div><label htmlFor="site-last-verified" className="block text-xs font-medium text-charcoal-700">{t('facilities.lastVerified')}</label><input id="site-last-verified" type="date" value={form.lastVerifiedAt} onChange={(e)=>setForm((p)=>({...p,lastVerifiedAt:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"/></div>
            <div className="sm:col-span-2"><label htmlFor="site-contact" className="block text-xs font-medium text-charcoal-700">{t('facilities.contact')}</label><input id="site-contact" value={form.contactInfo} onChange={(e)=>setForm((p)=>({...p,contactInfo:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"/></div>

            <div>
              <label htmlFor="site-lat" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.latitude')}
              </label>
              <input
                id="site-lat"
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm((p) => ({ ...p, latitude: e.target.value }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              />
            </div>

            <div>
              <label htmlFor="site-lng" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.longitude')}
              </label>
              <input
                id="site-lng"
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm((p) => ({ ...p, longitude: e.target.value }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              />
            </div>

            <div>
              <label htmlFor="site-hours" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.openingHours')}
              </label>
              <input
                id="site-hours"
                type="text"
                placeholder={t('adminFacilities.openingHoursPlaceholder')}
                value={form.openingHours}
                onChange={(e) => setForm((p) => ({ ...p, openingHours: e.target.value }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              />
            </div>

            <div>
              <label htmlFor="site-status" className="block text-xs font-medium text-charcoal-700">
                {t('adminFacilities.operationalStatus')}
              </label>
              <select
                id="site-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value, ...(e.target.value === 'operational' ? { temporaryClosureReason: '', expectedReopeningAt: '' } : {}) }))}
                className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900"
              >
                {STATUS_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {val === 'closed'
                      ? t('facilities.status.closedInactive')
                      : t(`facilities.status.${val}`, val)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-charcoal-700">
              {t('adminFacilities.acceptedMaterials')}
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {FACILITY_MATERIALS.map((category) => {
                const selected = form.acceptedMaterials.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => toggleMaterial(category)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${
                      selected
                        ? 'bg-brand-700 text-white ring-brand-700'
                        : 'bg-white text-charcoal-700 ring-border-default hover:border-brand-700'
                    }`}
                  >
                    {t(`categories.${category}`, category)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-charcoal-700">{t('facilities.openingDays', 'Opening days')}<input value={form.openingDays} onChange={(e)=>setForm((p)=>({...p,openingDays:e.target.value}))} placeholder={t('facilities.openingDaysPlaceholder', 'e.g. Monday–Saturday')} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm" /></label>
            <label className="text-xs font-medium text-charcoal-700">{t('facilities.capacityKg', 'Total capacity (kg)')}<input type="number" min="0" step="any" value={form.capacityKg} onChange={(e)=>setForm((p)=>({...p,capacityKg:e.target.value}))} placeholder={t('facilities.capacityUnknown', 'Unknown')} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm" /></label>
            <label className="text-xs font-medium text-charcoal-700">{t('facilities.capacityAvailableKg', 'Available capacity (kg)')}<input type="number" min="0" step="any" value={form.capacityAvailableKg} onChange={(e)=>setForm((p)=>({...p,capacityAvailableKg:e.target.value}))} placeholder={t('facilities.capacityUnknown', 'Unknown')} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm" /></label>
            {form.status === 'closed' && <><label className="text-xs font-medium text-charcoal-700">{t('facilities.closureReason', 'Temporary closure reason')}<input value={form.temporaryClosureReason} onChange={(e)=>setForm((p)=>({...p,temporaryClosureReason:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm" /></label><label className="text-xs font-medium text-charcoal-700">{t('facilities.expectedReopening', 'Expected reopening date')}<input type="date" value={form.expectedReopeningAt} onChange={(e)=>setForm((p)=>({...p,expectedReopeningAt:e.target.value}))} className="mt-1 block w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm" /></label></>}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {saving
                ? t('adminFacilities.saving')
                : editingId
                  ? t('adminFacilities.saveChanges')
                  : t('adminFacilities.createSite')}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="text-sm font-medium text-charcoal-600 hover:text-charcoal-900"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="py-16 text-center text-sm text-charcoal-500">
          {t('adminFacilities.loadingSites')}
        </div>
      ) : sites.length === 0 ? (
        <div className="rounded-lg border border-border-subtle bg-surface-muted/70 px-6 py-14 text-center">
          <p className="text-sm font-medium text-charcoal-900">
            {t('adminFacilities.noSitesTitle')}
          </p>
          <p className="mt-1 text-xs text-charcoal-500">
            {t('adminFacilities.noSitesSubtitle')}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-subtle bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-muted/70 text-xs font-medium text-charcoal-500">
                <tr>
                  <th className="px-4 py-3">{t('adminFacilities.colSite')}</th>
                  <th className="px-4 py-3">{t('adminFacilities.colMaterials')}</th>
                  <th className="px-4 py-3">{t('adminFacilities.colHours')}</th>
                  <th className="px-4 py-3">{t('adminFacilities.colStatus')}</th>
                  <th className="px-4 py-3 text-right">{t('adminFacilities.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {sites.map((site) => (
                  <tr key={site.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3">
                      <p className="font-medium text-charcoal-900">
                        {site.name}
                        {site.isDemo && (
                          <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                            {t('common.demo')}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-charcoal-500">{site.address}</p>
                      <p className="text-[11px] text-charcoal-500">{site.district && `${site.district} · ${site.regionZone} · `}{t(`facilities.verificationStatuses.${site.verificationStatus}`,site.verificationStatus)} · {t(`adminFacilities.approval.${site.approvalStatus}`,site.approvalStatus)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-charcoal-600">
                      {site.acceptedMaterials
                        .map((material) => t(`categories.${material}`, material))
                        .join(', ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-charcoal-600">{site.openingHours || t('facilities.hoursUnknown', 'Hours unknown')}<br/>{site.openingDays}<br/>{site.capacityAvailableKnown ? `${site.capacityAvailableKg} kg available` : site.capacityKnown ? `${site.capacityKg} kg total · ${t('facilities.capacityUnknown', 'available capacity unknown')}` : t('facilities.capacityUnknown', 'Capacity unknown')}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
                          STATUS_CLASSES[site.status] || STATUS_CLASSES.operational
                        }`}
                      >
                        {t(`facilities.status.${site.status}`, site.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEdit(site)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('common.edit')}</span>
                        </button>
                        {site.status !== 'closed' && (
                          <button
                            type="button"
                            onClick={() => handleDeactivate(site)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800"
                          >
                            <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('common.deactivate')}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
