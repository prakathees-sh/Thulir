import { useCallback, useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { useTranslation } from 'react-i18next';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  PRIORITY_LEVEL_OPTIONS,
  REPORT_STATUS_OPTIONS,
  formatPriorityLabel,
  formatReportStatus,
  getPriorityMarkerColor,
} from '../../config/navigation.js';
import { fetchAdminAnalytics, fetchAdminReports, fetchFacilities, fetchAdminTeamCoverageMap } from '../../services/api.js';
import IntelligenceMap from '../../components/reports/IntelligenceMap.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { FACILITY_NEUTRAL_COLOR, getFacilityCategory, getFacilityMarkerColor } from '../../config/facilityCategories.js';
import WasteCategoryLegend from '../../components/reports/WasteCategoryLegend.jsx';
import { filterMapCoordinates } from '../../services/mapCoordinates.js';

const DEFAULT_CENTER = [28.6139, 77.209];

const createPriorityPin = (level) => {
  const color = getPriorityMarkerColor(level);
  return L.divIcon({
    className: 'ecotrack-admin-pin',
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -10],
  });
};

const sitePin = (site) => { const color = getFacilityMarkerColor(site.acceptedMaterials); return L.divIcon({ className: 'ecotrack-site-pin', html: `<span style="display:block;width:20px;height:20px;transform:rotate(45deg);border:3px solid white;border-radius:4px;background:${color};box-shadow:0 1px 6px #123c2d88"></span>`, iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -10] }); };

function FitMarkersToBounds({ reports }) {
  const map = useMap();

  useEffect(() => {
    if (!reports || reports.length === 0) return;
    const valid = filterMapCoordinates(reports);
    if (valid.length === 0) return;
    if (valid.length === 1) {
      map.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 14);
      return;
    }
    const bounds = L.latLngBounds(
      valid.map((r) => [Number(r.latitude), Number(r.longitude)])
    );
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }, [map, reports]);

  return null;
}

export default function AdminMapPage({ onOpenReport }) {
  const { t } = useTranslation();
  const [reports, setReports] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [teamCoverage, setTeamCoverage] = useState([]);
  const [coverageZones,setCoverageZones]=useState([]);
  const [layers,setLayers]=useState({reports:true,hotspots:true,sites:true,teams:false});
  const [hotspotRadiusKm, setHotspotRadiusKm] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [mapLibreFailed, setMapLibreFailed] = useState(false);
  const { resolvedTheme } = useTheme();

  const icons = useMemo(
    () => ({
      low: createPriorityPin('low'),
      medium: createPriorityPin('medium'),
      high: createPriorityPin('high'),
      critical: createPriorityPin('critical'),
    }),
    []
  );

  const loadReports = useCallback(
    async (signal) => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await fetchAdminReports(
          {
            priority: priorityFilter,
            status: statusFilter,
          },
          signal
        );
        setReports(result.reports || []);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || t('admin.mapLoadError'));
      } finally {
        setIsLoading(false);
      }
    },
    [priorityFilter, statusFilter, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadReports(controller.signal);
    return () => controller.abort();
  }, [loadReports]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([fetchAdminAnalytics('daily', controller.signal), fetchFacilities({}, controller.signal),fetchAdminTeamCoverageMap(controller.signal)]).then(([analyticsResult, facilitiesResult,coverageResult]) => {
      if (controller.signal.aborted) return;
      if (analyticsResult.status === 'fulfilled') {
        setHotspots(analyticsResult.value.hotspots?.clusters || []);
        setHotspotRadiusKm(analyticsResult.value.hotspots?.radiusKm || 1);
      }
      if (facilitiesResult.status === 'fulfilled') setFacilities(facilitiesResult.value.facilities || []);
      if (coverageResult.status === 'fulfilled') {setTeamCoverage(coverageResult.value.features||[]);setCoverageZones(coverageResult.value.zones||[]);}
    });
    return () => controller.abort();
  }, []);

  const validReports = useMemo(() => filterMapCoordinates(reports), [reports]);

  return (
    <div className="space-y-6">
      <div className="border-b border-border-subtle pb-5">
        <h2 className="text-2xl font-semibold tracking-tight text-charcoal-900">
          {t('admin.mapTitle')}
        </h2>
        <p className="mt-1 text-sm text-charcoal-500">
          {t('admin.mapPageSubtitle')}
        </p>
      </div>

      {/* Filters + Legend */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-border-subtle bg-surface-muted/60 p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label={t('admin.filterByPriority')}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-md border border-border-default bg-white px-3 py-1.5 text-sm text-charcoal-900 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
          >
            <option value="all">{t('admin.allPriorities')}</option>
            {PRIORITY_LEVEL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(`priority.${opt.value}`, opt.label)} ({opt.range})
              </option>
            ))}
          </select>

          <select
            aria-label={t('admin.filterByStatus')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-border-default bg-white px-3 py-1.5 text-sm text-charcoal-900 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700"
          >
            <option value="all">{t('admin.allStatuses')}</option>
            {REPORT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(`status.${opt.value}`, opt.label)}
              </option>
            ))}
          </select>

          <span className="text-xs text-charcoal-500">
            {t('admin.reportMarkersCount', { count: validReports.length })}
          </span>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-charcoal-700">
          {PRIORITY_LEVEL_OPTIONS.map((opt) => (
            <span key={opt.value} className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 rounded-full border border-white shadow-sm"
                style={{ backgroundColor: opt.markerColor }}
                aria-hidden="true"
              />
              <span>
                {t(`priority.${opt.value}`, opt.label)} ({opt.range})
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">{[['reports','admin.mapReportsLegend','Reports'],['hotspots','analytics.hotspotsTitle','Hotspots'],['sites','facilities.title','Drop-off sites'],['teams','workforce.coverageZones','Team coverage zones']].map(([key,tr,fallback])=><button key={key} type="button" aria-pressed={layers[key]} onClick={()=>setLayers(previous=>({...previous,[key]:!previous[key]}))} className={`rounded-full border px-3 py-1.5 font-semibold ${layers[key]?'border-forest-900 bg-forest-900 text-white':'border-border-default bg-white text-charcoal-700'}`}>{t(tr,fallback)}</button>)}</div>
      {layers.teams&&coverageZones.length>0&&<div className="rounded-lg border border-border-subtle bg-white p-3"><p className="text-xs font-semibold text-charcoal-800">{t('workforce.coverageZones','Team coverage zones')}</p><div className="mt-2 flex flex-wrap gap-1.5">{coverageZones.map((item,index)=><span key={`${item.teamId}-${item.zone}-${index}`} title={`${item.teamName} · ${item.organizationName}`} className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] text-emerald-900">{item.zone} · {item.teamName}</span>)}</div><p className="mt-2 text-[10px] text-charcoal-500">{t('workforce.noBoundaryData','Coverage is recorded by zone name; team-specific polygon boundaries are not configured.')}</p></div>}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {!mapLibreFailed ? <IntelligenceMap reports={layers.reports?validReports:[]} hotspots={layers.hotspots?hotspots:[]} facilities={layers.sites?facilities:[]} teamCoverage={layers.teams?teamCoverage:[]} onOpenReport={onOpenReport} theme={resolvedTheme} onFallback={setMapLibreFailed} /> : <div className="leaflet-map-frame relative overflow-hidden rounded-lg border border-border-default bg-surface-muted">
        <WasteCategoryLegend className="absolute left-3 top-3 z-[500] max-w-[min(96%,26rem)]" />
        <button type="button" onClick={() => setMapLibreFailed(false)} className="absolute right-3 top-3 z-[500] min-h-10 rounded-lg border border-border-default bg-surface px-3 text-xs font-semibold text-charcoal-800 shadow-card">{t('admin.retryPreferredMap')}</button>
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={12}
          scrollWheelZoom={true}
          className="h-[520px] w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitMarkersToBounds reports={[...validReports, ...filterMapCoordinates(hotspots), ...filterMapCoordinates(facilities)]} />
          {layers.hotspots&&filterMapCoordinates(hotspots).map((hotspot, index) => <Circle key={`hotspot-${index}`} center={[Number(hotspot.latitude), Number(hotspot.longitude)]} radius={hotspotRadiusKm * 1000} pathOptions={{ color: '#c87523', weight: 2, fillColor: '#e19a38', fillOpacity: 0.13 }}><Popup><div className="text-xs"><b>{t('analytics.hotspotsTitle', 'Hotspot')}</b><p className="mt-1">{hotspot.unresolvedCount} {t('intelligence.unresolvedReports', 'unresolved reports')} · {hotspot.reportCount} {t('intelligence.reports', 'reports')}</p><p>{t(`categories.${hotspot.dominantCategory}`, hotspot.dominantCategory)} · {hotspot.averagePriority}/100</p></div></Popup></Circle>)}
          {layers.reports&&validReports.map((report) => (
            <Marker
              key={report.id}
              position={[Number(report.latitude), Number(report.longitude)]}
              icon={icons[report.priority.level] || icons.low}
            >
              <Popup>
                <div className="min-w-[180px] space-y-1.5 text-xs text-charcoal-900">
                  <p className="font-semibold">{t('myReports.reportNumber', { id: report.id })}</p>
                  <p className="text-charcoal-700">{t(`categories.${report.category}`, report.category)}</p>
                  <p>
                    <span className="text-charcoal-500">{t('common.priority')}: </span>
                    <span className="font-medium">
                      {t(`priority.${report.priority.level}`, formatPriorityLabel(report.priority.level))} ({report.priority.score}/100)
                    </span>
                  </p>
                  <p>
                    <span className="text-charcoal-500">{t('common.status')}: </span>
                    <span className="font-medium">
                      {t(`status.${report.status}`, formatReportStatus(report.status))}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenReport(report.id)}
                    className="mt-1 inline-block font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800"
                  >
                    {t('admin.viewReport')}
                  </button>
                </div>
              </Popup>
            </Marker>
          ))}
          {layers.sites&&filterMapCoordinates(facilities).map((facility) => <Marker key={`site-${facility.id}`} position={[Number(facility.latitude), Number(facility.longitude)]} icon={sitePin(facility)}><Popup><div className="max-w-56 space-y-1 text-xs"><b>{facility.name}</b>{facility.address && <p>{facility.address}</p>}<p>{t(`facilities.status.${facility.status}`, facility.status)}</p><strong>{t('facilities.acceptedMaterials', 'Accepted waste')}:</strong><div className="flex flex-wrap gap-1">{(facility.acceptedMaterials || []).map((material) => { const color = getFacilityCategory(material)?.color || FACILITY_NEUTRAL_COLOR; return <span key={material} className="rounded-full px-2 py-1 text-[10px] font-semibold" style={{ backgroundColor: `${color}2b`, border: `1px solid ${color}` }}>{t(`categories.${material}`, material)}</span>; })}</div>{facility.openingHours && <p>{facility.openingHours}</p>}<a className="mt-2 inline-flex min-h-8 items-center font-semibold text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${facility.latitude},${facility.longitude}`}>{t('facilities.getDirections', 'Get directions')}</a></div></Popup></Marker>)}
        </MapContainer>
      </div>}

      {isLoading && (
        <p className="text-xs text-charcoal-500">{t('admin.updatingMapMarkers')}</p>
      )}
    </div>
  );
}
