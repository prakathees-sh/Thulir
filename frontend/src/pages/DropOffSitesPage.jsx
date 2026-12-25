import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Clock, ExternalLink, MapPin, Search } from 'lucide-react';
import { FACILITY_MAP_CATEGORIES, filterFacilitiesByMaterials, getFacilityCategory, getFacilityMarkerColor } from '../config/facilityCategories.js';
import WasteCategoryLegend from '../components/reports/WasteCategoryLegend.jsx';
import { fetchFacilities } from '../services/api.js';
import { TNPCB_ZONES, TN_DISTRICTS } from '../config/tnRegions.js';

const DEFAULT_CENTER = [28.6139, 77.209];

const STATUS_CLASSES = {
  operational: 'bg-brand-50 text-brand-700 ring-brand-100',
  maintenance: 'bg-amber-50 text-amber-800 ring-amber-200',
  closed: 'bg-red-50 text-red-800 ring-red-200',
};

const createSitePin = (site) => {
  const color = getFacilityMarkerColor(site.acceptedMaterials);
  return L.divIcon({
    className: 'ecotrack-site-pin',
    html: `<div style="width:24px;height:24px;transform:rotate(45deg);border-radius:4px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 6px rgba(18,60,45,0.35);"></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  });
};

const getDirectionsUrl = (lat, lng) =>
  `https://www.openstreetmap.org/directions?to=${encodeURIComponent(`${lat},${lng}`)}`;

function FitSitesToBounds({ sites }) {
  const map = useMap();

  useEffect(() => {
    const valid = (sites || []).filter(
      (s) => Number.isFinite(Number(s.latitude)) && Number.isFinite(Number(s.longitude))
    );
    if (valid.length === 0) return;
    if (valid.length === 1) {
      map.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 14);
      return;
    }
    const bounds = L.latLngBounds(valid.map((s) => [Number(s.latitude), Number(s.longitude)]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }, [map, sites]);

  return null;
}

export default function DropOffSitesPage() {
  const { t } = useTranslation();
  const [sites, setSites] = useState([]);
  const [directoryListings, setDirectoryListings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [selectedMaterials, setSelectedMaterials] = useState([]);
  const [districtFilter, setDistrictFilter] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [demoMode, setDemoMode] = useState(false);
  const availableDistricts = zoneFilter === 'all' ? TN_DISTRICTS : (TNPCB_ZONES[zoneFilter] || []);

  const visibleSites = useMemo(() => filterFacilitiesByMaterials(sites, selectedMaterials), [sites, selectedMaterials]);
  const visibleDirectoryListings = useMemo(() => filterFacilitiesByMaterials(directoryListings, selectedMaterials), [directoryListings, selectedMaterials]);

  const loadSites = useCallback(
    async (signal) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetchFacilities({ search, district: districtFilter, regionZone: zoneFilter, demoMode }, signal);
        setSites(res.facilities || []);
        setDirectoryListings(res.directoryListings || []);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || t('facilities.loadError'));
      } finally {
        setIsLoading(false);
      }
    },
    [search, districtFilter, zoneFilter, demoMode, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadSites(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadSites]);

  return (
    <section className="mx-auto max-w-6xl px-6 py-12 sm:px-8 sm:py-16">
      <div className="border-b border-border-subtle pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
          {t('facilities.title')}
        </h1>
        <p className="mt-2.5 text-base text-charcoal-500">
          {t('facilities.subtitleFull')}
        </p>
      </div>

      {demoMode && (
        <p className="mt-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">{t('facilities.demoModeEnabled')}</span>{' '}
          {t('facilities.demoModeExplanation')}
        </p>
      )}

      <div className="mt-5 flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-muted/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-semibold text-charcoal-900">{t('facilities.hackathonDemoMode')}</p><p className="mt-0.5 text-xs text-charcoal-500">{t('facilities.demoModeSummary')}</p></div>
        <button type="button" role="switch" aria-checked={demoMode} onClick={() => setDemoMode((enabled) => !enabled)} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${demoMode ? 'border-amber-700 bg-amber-100 text-amber-950' : 'border-border-default bg-white text-charcoal-700 hover:border-brand-600'}`}><span className={`h-2.5 w-2.5 rounded-full ${demoMode ? 'bg-amber-700' : 'bg-charcoal-300'}`} aria-hidden="true" />{demoMode ? t('facilities.demoModeOn') : t('facilities.demoModeOff')}</button>
      </div>

      {/* Search & waste-type filter */}
      <div className="mt-6 grid gap-3 rounded-lg border border-border-subtle bg-surface-muted/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-charcoal-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('facilities.searchPlaceholderFull')}
            className="block w-full rounded-md border border-border-default bg-white py-2 pr-3 pl-9 text-sm text-charcoal-900 placeholder:text-charcoal-400 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4">
          <p className="mb-2 text-xs font-semibold text-charcoal-700">{t('facilities.filterByWasteType')}</p>
          <div className="flex flex-wrap gap-2">
            {FACILITY_MAP_CATEGORIES.map((category) => {
              const selected = selectedMaterials.includes(category.value);
              return <button key={category.value} type="button" aria-pressed={selected} onClick={() => setSelectedMaterials((current) => selected ? current.filter((value) => value !== category.value) : [...current, category.value])} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${selected ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-border-default bg-white text-charcoal-700 hover:border-brand-600'}`}><span className="h-3 w-3 rotate-45 border border-white shadow-sm" style={{ backgroundColor: category.color }} aria-hidden="true"/><span>{t(category.labelKey, category.value)}</span></button>;
            })}
            <button type="button" aria-pressed={!selectedMaterials.length} onClick={() => setSelectedMaterials([])} className={`inline-flex min-h-10 items-center rounded-full border px-3 text-xs font-semibold ${!selectedMaterials.length ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-border-default bg-white text-charcoal-700 hover:border-brand-600'}`}>{t('facilities.allSites', 'All sites')}</button>
            {(selectedMaterials.length > 0 || search || districtFilter !== 'all' || zoneFilter !== 'all') && <button type="button" onClick={() => { setSelectedMaterials([]); setSearch(''); setDistrictFilter('all'); setZoneFilter('all'); }} className="min-h-10 rounded-full px-3 text-xs font-semibold text-brand-700 underline underline-offset-2">{t('facilities.clearFilters', 'Clear filters')}</button>}
          </div>
        </div>
        <select aria-label={t('facilities.regionZoneFilter')} value={zoneFilter} onChange={(e) => { setZoneFilter(e.target.value); setDistrictFilter('all'); }} className="rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900">
          <option value="all">{t('facilities.allZones')}</option>
          {Object.keys(TNPCB_ZONES).map((zone) => <option key={zone} value={zone}>{zone}</option>)}
        </select>
        <select aria-label={t('facilities.districtFilter')} value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)} className="rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900">
          <option value="all">{t('facilities.allDistricts')}</option>
          {availableDistricts.map((district) => <option key={district} value={district}>{district}</option>)}
        </select>
      </div>

      {isLoading && (
        <div className="py-16 text-center text-sm text-charcoal-500">
          {t('facilities.loading')}
        </div>
      )}

      {!isLoading && error && (
        <div className="mt-8 rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => loadSites()}
            className="mt-3 font-medium underline underline-offset-4"
          >
            {t('common.tryAgain')}
          </button>
        </div>
      )}

      {!isLoading && !error && (
        <div className="mt-8 space-y-8">
          {/* Interactive Map */}
          <div className="leaflet-map-frame relative overflow-hidden rounded-lg border border-border-default bg-surface-muted">
            <WasteCategoryLegend className="absolute left-3 top-3 z-[500] max-w-[min(96%,26rem)]" />
            <MapContainer
              center={DEFAULT_CENTER}
              zoom={11}
              scrollWheelZoom={false}
              className="h-80 w-full sm:h-96"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <FitSitesToBounds sites={visibleSites} />
              {visibleSites
                .filter(
                  (site) =>
                    Number.isFinite(Number(site.latitude)) &&
                    Number.isFinite(Number(site.longitude))
                )
                .map((site) => (
                  <Marker
                    key={site.id}
                    position={[Number(site.latitude), Number(site.longitude)]}
                    icon={createSitePin(site)}
                  >
                    <Popup>
                      <div className="min-w-[180px] space-y-1 text-xs text-charcoal-900">
                        <p className="font-semibold">{site.name}</p>
                        {site.address && <p className="text-charcoal-600">{site.address}</p>}
                        {site.district && <p className="text-charcoal-600">{t('facilities.districtFilter')}: {site.district}</p>}
                        <p className="text-charcoal-500">{t('facilities.statusLabel')}: {t(`facilities.status.${site.status}`, site.status)} · {t(`facilities.verificationStatuses.${site.verificationStatus}`, site.verificationStatus)}</p>
                        {site.isDemo && <p className="rounded bg-amber-50 px-2 py-1 font-semibold text-amber-900">{t('facilities.demoSiteLabel')}</p>}
                        <p className="mt-1 text-charcoal-600">{t('facilities.acceptedMaterials')}:</p>
                        <div className="flex flex-wrap gap-1">{site.acceptedMaterials.map((material) => { const category = getFacilityCategory(material); return <span key={material} className="rounded-full px-2 py-1 text-[10px] font-semibold text-slate-950" style={{ backgroundColor: `${category?.color || '#64748b'}33`, border: `1px solid ${category?.color || '#64748b'}` }}>{t(`categories.${material}`, material)}</span>; })}</div>
                        {site.openingHours && <p className="text-charcoal-500">{site.openingHours}</p>}
                        {site.openingDays && <p className="text-charcoal-500">{site.openingDays}</p>}
                        {site.status === 'closed' && <p className="rounded bg-red-50 px-2 py-1 font-semibold text-red-800">{t('facilities.temporarilyClosed', 'Temporarily closed')}{site.temporaryClosureReason ? `: ${site.temporaryClosureReason}` : ''}{site.expectedReopeningAt ? ` · ${t('facilities.expectedReopening', 'Expected reopening')}: ${site.expectedReopeningAt}` : ''}</p>}
                        <p className="text-charcoal-600">{site.capacityAvailableKnown ? `${t('facilities.capacityAvailableKg', 'Available capacity')}: ${site.capacityAvailableKg} kg` : site.capacityKnown ? `${t('facilities.capacityKg', 'Total capacity')}: ${site.capacityKg} kg · ${t('facilities.capacityUnknown', 'available capacity unknown')}` : t('facilities.capacityUnknown', 'Capacity unknown')}</p>
                        <a
                          href={getDirectionsUrl(site.latitude, site.longitude)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-700 underline"
                        >
                          <span>{t('facilities.getDirections')}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </Popup>
                  </Marker>
                ))}
            </MapContainer>
          </div>

          {/* Site Cards */}
          {visibleSites.length === 0 ? (
            <div className="rounded-lg border border-border-subtle bg-surface-muted/70 px-6 py-14 text-center">
              <p className="text-sm font-medium text-charcoal-900">
                {selectedMaterials.length ? t('facilities.noCategoryMatches') : t('facilities.noVerifiedPublicSites')}
              </p>
              <p className="mt-1 text-xs text-charcoal-500">
                {selectedMaterials.length ? t('facilities.emptySubtitleFull') : t('facilities.noVerifiedPublicSitesDetail')}
              </p>
              {districtFilter === 'Karur' && <p className="mx-auto mt-3 max-w-xl rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">{t('facilities.karurDemoNotice')}</p>}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {visibleSites.map((site) => {
                const statusClass = STATUS_CLASSES[site.status] || STATUS_CLASSES.operational;
                return (
                  <article
                    key={site.id}
                    className="flex flex-col rounded-lg border border-border-subtle bg-white p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-base font-semibold text-charcoal-900">
                        {site.name}
                      </h2>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {site.isDemo && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                            {t('facilities.demoSiteShort')}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${statusClass}`}
                        >
                          {t(`facilities.status.${site.status}`, site.status)}
                        </span>
                      </div>
                    </div>

                    {site.address && <p className="mt-2 flex items-start gap-1.5 text-sm text-charcoal-600">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
                      <span>{site.address}</span>
                    </p>}

                    {site.isDemo && <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{t('facilities.demoSiteLabel')}</p>}
                    {site.district && <p className="mt-2 text-xs text-charcoal-500">{t('facilities.districtFilter')}: {site.district} · {t('facilities.verificationStatuses.' + site.verificationStatus, site.verificationStatus)}</p>}

                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-charcoal-500">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-charcoal-400" aria-hidden="true" />
                      <span>{site.openingHours || t('facilities.hoursUnknown', 'Hours not provided')}</span>
                    </p>
                    {site.openingDays && <p className="mt-1 text-xs text-charcoal-500">{site.openingDays}</p>}
                    {site.status === 'closed' && <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{t('facilities.temporarilyClosed', 'Temporarily closed')}{site.temporaryClosureReason ? `: ${site.temporaryClosureReason}` : ''}{site.expectedReopeningAt ? ` · ${t('facilities.expectedReopening', 'Expected reopening')}: ${site.expectedReopeningAt}` : ''}</p>}
                    <p className="mt-1 text-xs text-charcoal-600">{site.capacityAvailableKnown ? `${t('facilities.capacityAvailableKg', 'Available capacity')}: ${site.capacityAvailableKg} kg` : site.capacityKnown ? `${t('facilities.capacityKg', 'Total capacity')}: ${site.capacityKg} kg · ${t('facilities.capacityUnknown', 'available capacity unknown')}` : t('facilities.capacityUnknown', 'Capacity unknown')}</p>

                    <p className="mt-1 text-xs text-charcoal-400">
                      {t('common.coordinates', {
                        lat: Number(site.latitude).toFixed(5),
                        lng: Number(site.longitude).toFixed(5),
                      })}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {site.acceptedMaterials.map((material) => (
                        <span key={material} className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold text-charcoal-900" style={{ backgroundColor: `${getFacilityCategory(material)?.color || '#64748b'}25`, borderColor: getFacilityCategory(material)?.color || '#64748b' }}>
                          {t(`categories.${material}`, material)}
                        </span>
                      ))}
                    </div>

                    <div className="mt-5 border-t border-border-subtle pt-3">
                      <a
                        href={getDirectionsUrl(site.latitude, site.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800"
                      >
                        <span>{t('facilities.viewDirections')}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {visibleDirectoryListings.length > 0 && <section className="border-t border-border-subtle pt-6"><h2 className="font-display text-xl font-semibold text-charcoal-900">{t('facilities.directoryListings')}</h2><p className="mt-1 text-sm text-charcoal-500">{t('facilities.directoryListingsNote')}</p><div className="mt-4 grid gap-3 md:grid-cols-2">{visibleDirectoryListings.map((item) => <article key={item.id} className="rounded-lg border border-border-subtle bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-charcoal-900">{item.name}</h3><span className="rounded-full bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900">{t('facilities.notPubliclyVerified')}</span></div><p className="mt-2 text-xs text-charcoal-600">{item.address}</p><p className="mt-1 text-xs text-charcoal-500">{item.district} · {t('facilities.tnpcbRecyclerZone')}: {item.regionZone}</p><div className="mt-2 flex flex-wrap gap-1.5">{item.acceptedMaterials.map((material) => <span key={material} className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-charcoal-700">{t(`categories.${material}`, material)}</span>)}</div>{item.contactInfo && <p className="mt-2 text-xs text-charcoal-600">{item.contactInfo}</p>}<p className="mt-2 text-[11px] text-charcoal-500">{t('facilities.noPublicAccessEvidence')}</p><a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-brand-700 underline">{t('facilities.viewSource')}</a></article>)}</div></section>}
        </div>
      )}
    </section>
  );
}
