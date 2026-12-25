import { useEffect, useRef, useState } from 'react';
import { Box, Compass, Flame, Map as MapIcon, MapPin, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FACILITY_NEUTRAL_COLOR, getFacilityCategory } from '../../config/facilityCategories.js';
import WasteCategoryLegend from './WasteCategoryLegend.jsx';
import { filterMapCoordinates } from '../../services/mapCoordinates.js';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
const PRIORITY_COLORS = ['match', ['get', 'priorityLevel'], 'critical', '#b94132', 'high', '#d67932', 'medium', '#c19a35', 'low', '#15825c', '#65766b'];

const reportCollection = (reports) => ({
  type: 'FeatureCollection',
  features: filterMapCoordinates(reports || []).map((report) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(report.longitude), Number(report.latitude)] },
    properties: { id: report.id, category: report.category, issueCategory: report.issueCategory || '', status: report.status, score: report.priority?.score || 0, priorityLevel: report.priority?.level || 'low', assignedTeamName: report.assignedTeamName || '', assignedOrganizationName: report.assignedOrganizationName || '' },
  })),
});

const pointCollection = (items, mapProperties) => ({
  type: 'FeatureCollection',
  features: filterMapCoordinates(items || []).map((item) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(item.longitude), Number(item.latitude)] },
    properties: mapProperties(item),
  })),
});

export default function IntelligenceMap({ reports, hotspots = [], facilities = [], teamCoverage = [], onOpenReport, theme = 'light', onFallback }) {
  const { t } = useTranslation();
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [mode, setMode] = useState('2d');
  const [reportView, setReportView] = useState('markers');
  const [selection, setSelection] = useState(null);
  const [failed, setFailed] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ reports, hotspots, facilities, teamCoverage, onOpenReport, mode, reportView });
  const style = theme === 'dark' ? STYLE_DARK : STYLE_LIGHT;

  useEffect(() => {
    latest.current = { reports, hotspots, facilities, teamCoverage, onOpenReport, mode, reportView };
  }, [reports, hotspots, facilities, teamCoverage, onOpenReport, mode, reportView]);

  useEffect(() => {
    if (!containerRef.current || failed) return undefined;
    setMapLoaded(false);
    setMapError(false);
    const probe = document.createElement('canvas');
    if (!probe.getContext('webgl2')) {
      setFailed(true);
      onFallback?.(true);
      return undefined;
    }

    let cancelled = false;
    let map;
    let observer;
    let resizeFrame;
    const initialize = async () => {
      const maplibre = await import('maplibre-gl');
      await import('maplibre-gl/dist/maplibre-gl.css');
      if (cancelled || !containerRef.current) return;
      map = new maplibre.Map({
        container: containerRef.current,
        style,
        center: [77.209, 28.6139],
        zoom: 11,
        pitch: latest.current.mode === '3d' ? 54 : 0,
        bearing: latest.current.mode === '3d' ? -18 : 0,
        attributionControl: true,
        dragRotate: true,
        touchPitch: false,
        cooperativeGestures: true,
      });
      mapRef.current = map;
      map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), 'top-right');
      map.on('error', (event) => {
        if (!cancelled && event?.error) setMapError(true);
      });
      const resize = () => map?.resize();
      observer = typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(resize)
        : null;
      if (observer && containerRef.current) observer.observe(containerRef.current);
      resizeFrame = requestAnimationFrame(resize);
      map.on('load', () => {
        if (cancelled) return;
        setMapLoaded(true);
        const current = latest.current;
        map.addSource('ecotrack-team-coverage', { type: 'geojson', data: { type: 'FeatureCollection', features: current.teamCoverage || [] } });
        map.addLayer({ id: 'ecotrack-team-coverage-fill', type: 'fill', source: 'ecotrack-team-coverage', paint: { 'fill-color': '#16825d', 'fill-opacity': 0.12 } });
        map.addLayer({ id: 'ecotrack-team-coverage-outline', type: 'line', source: 'ecotrack-team-coverage', paint: { 'line-color': '#16825d', 'line-width': 2, 'line-dasharray': [2,1] } });
        map.addSource('ecotrack-reports', { type: 'geojson', data: reportCollection(current.reports), cluster: true, clusterRadius: 46, clusterMaxZoom: 14 });
        map.addSource('ecotrack-report-heatmap-source', { type: 'geojson', data: pointCollection(current.reports, (item) => ({ score: item.priority?.score || 0 })) });
        map.addLayer({ id: 'ecotrack-report-heatmap', type: 'heatmap', source: 'ecotrack-report-heatmap-source', layout: { visibility: current.reportView === 'heatmap' ? 'visible' : 'none' }, paint: { 'heatmap-weight': ['interpolate', ['linear'], ['get', 'score'], 0, 0.2, 100, 1], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 9, 1.3, 15, 2], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 12, 9, 24, 15, 34], 'heatmap-opacity': 0.72, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(32,110,76,0)', 0.25, '#76a982', 0.55, '#e9b74d', 0.82, '#df7045', 1, '#9e2634'] } });
        map.addLayer({ id: 'ecotrack-report-clusters', type: 'circle', source: 'ecotrack-reports', layout: { visibility: current.reportView === 'markers' ? 'visible' : 'none' }, filter: ['has', 'point_count'], paint: { 'circle-color': ['step', ['get', 'point_count'], '#16825d', 10, '#0e6d4c', 35, '#0a563c'], 'circle-radius': ['step', ['get', 'point_count'], 18, 10, 23, 35, 29], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2, 'circle-opacity': 0.94 } });
        map.addLayer({ id: 'ecotrack-report-cluster-count', type: 'symbol', source: 'ecotrack-reports', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12 }, paint: { 'text-color': '#ffffff' } });
        map.addLayer({ id: 'ecotrack-report-points', type: 'circle', source: 'ecotrack-reports', layout: { visibility: current.reportView === 'markers' ? 'visible' : 'none' }, filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'score'], 0, 6, 100, 10], 'circle-color': PRIORITY_COLORS, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2, 'circle-opacity': 0.98 } });

        map.addSource('ecotrack-hotspots', { type: 'geojson', data: pointCollection(current.hotspots, (item) => ({ reportCount: item.reportCount || 0, unresolvedCount: item.unresolvedCount || 0, averagePriority: item.averagePriority || 0, dominantCategory: item.dominantCategory || '' })) });
        map.addLayer({ id: 'ecotrack-hotspot-rings', type: 'circle', source: 'ecotrack-hotspots', paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'reportCount'], 2, 22, 10, 42, 30, 64], 'circle-color': '#e19a38', 'circle-opacity': 0.13, 'circle-stroke-color': '#c87523', 'circle-stroke-opacity': 0.8, 'circle-stroke-width': 2 } });
        map.addLayer({ id: 'ecotrack-hotspot-count', type: 'symbol', source: 'ecotrack-hotspots', layout: { 'text-field': ['to-string', ['get', 'reportCount']], 'text-size': 11, 'text-allow-overlap': true }, paint: { 'text-color': '#814518', 'text-halo-color': '#fff8e9', 'text-halo-width': 1.5 } });

        map.addSource('ecotrack-facilities', { type: 'geojson', data: pointCollection(current.facilities, (item) => ({ id: item.id, name: item.name, address: item.address || '', openingHours: item.openingHours || '', status: item.status || '', acceptedMaterials: item.acceptedMaterials || [] })) });
        const facilityColor = ['case', ['==', ['length', ['get', 'acceptedMaterials']], 1], ['match', ['at', 0, ['get', 'acceptedMaterials']], 'Organic Waste', '#15803d', 'Paper and Cardboard', '#2563eb', 'Plastic Waste', '#ca8a04', 'Hazardous Waste', '#dc2626', 'Used Oil', '#dc2626', 'Electronic Waste', '#7e22ce', 'Battery Waste', '#7e22ce', FACILITY_NEUTRAL_COLOR], FACILITY_NEUTRAL_COLOR];
        map.addLayer({ id: 'ecotrack-facility-points', type: 'symbol', source: 'ecotrack-facilities', layout: { 'text-field': '◆', 'text-size': 21, 'text-allow-overlap': true }, paint: { 'text-color': facilityColor, 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } });

        if (mode === '3d' && map.getSource('openmaptiles')) {
          const beforeId = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id;
          map.addLayer({ id: 'ecotrack-buildings-3d', source: 'openmaptiles', 'source-layer': 'building', type: 'fill-extrusion', minzoom: 14, paint: { 'fill-extrusion-color': theme === 'dark' ? '#777b77' : '#aaa9a2', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0], 'fill-extrusion-opacity': 0.58 } }, beforeId);
        }

        map.on('click', 'ecotrack-report-clusters', (event) => {
          const feature = event.features?.[0];
          if (!feature) return;
          const source = map.getSource('ecotrack-reports');
          source.getClusterExpansionZoom(feature.properties.cluster_id, (error, zoom) => {
            if (!error) map.easeTo({ center: feature.geometry.coordinates, zoom });
          });
        });
        map.on('click', 'ecotrack-report-points', (event) => {
          const id = Number(event.features?.[0]?.properties?.id);
          const report = (latest.current.reports || []).find((item) => String(item.id) === String(id));
          if (report) {
            setSelection({ type: 'report', item: report });
            map.flyTo({ center: event.features[0].geometry.coordinates, zoom: Math.max(map.getZoom(), 13), duration: 500 });
          }
        });
        map.on('click', 'ecotrack-hotspot-rings', (event) => {
          const p = event.features?.[0]?.properties;
          if (p) setSelection({ type: 'hotspot', item: { ...p, reportCount: Number(p.reportCount), unresolvedCount: Number(p.unresolvedCount), averagePriority: Number(p.averagePriority) } });
        });
        map.on('click', 'ecotrack-facility-points', (event) => {
          const p = event.features?.[0]?.properties;
          const coordinates = event.features?.[0]?.geometry?.coordinates || [];
          if (p) setSelection({ type: 'facility', item: { ...p, longitude: coordinates[0], latitude: coordinates[1], acceptedMaterials: Array.isArray(p.acceptedMaterials) ? p.acceptedMaterials : JSON.parse(p.acceptedMaterials || '[]') } });
        });
        map.on('click','ecotrack-team-coverage-fill',(event)=>{const properties=event.features?.[0]?.properties;if(properties)setSelection({type:'team',item:properties});});
        for (const layer of ['ecotrack-report-clusters', 'ecotrack-report-points', 'ecotrack-hotspot-rings', 'ecotrack-facility-points','ecotrack-team-coverage-fill']) {
          map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
          map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
        }

        const points = filterMapCoordinates([...(current.reports || []), ...(current.hotspots || []), ...(current.facilities || [])]);
        if (points.length === 1) map.flyTo({ center: [Number(points[0].longitude), Number(points[0].latitude)], zoom: 13 });
        else if (points.length > 1) {
          const bounds = new maplibre.LngLatBounds();
          points.forEach((item) => bounds.extend([Number(item.longitude), Number(item.latitude)]));
          map.fitBounds(bounds, { padding: 55, maxZoom: 14, duration: 500 });
        }
      });
    };

    initialize().catch(() => {
      if (!cancelled) {
        setFailed(true);
        onFallback?.(true);
      }
    });
    return () => { cancelled = true; observer?.disconnect(); if (resizeFrame) cancelAnimationFrame(resizeFrame); map?.remove(); mapRef.current = null; };
  }, [style, attempt, failed, onFallback]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ pitch: mode === '3d' ? 54 : 0, bearing: mode === '3d' ? -18 : 0, duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 350 });
    if (map.getLayer('ecotrack-report-heatmap')) {
      map.setLayoutProperty('ecotrack-report-heatmap', 'visibility', reportView === 'heatmap' ? 'visible' : 'none');
      map.setLayoutProperty('ecotrack-report-clusters', 'visibility', reportView === 'markers' ? 'visible' : 'none');
      map.setLayoutProperty('ecotrack-report-points', 'visibility', reportView === 'markers' ? 'visible' : 'none');
    }
  }, [mode, reportView]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const update = () => {
      map.getSource('ecotrack-reports')?.setData(reportCollection(reports));
      map.getSource('ecotrack-report-heatmap-source')?.setData(pointCollection(reports, (item) => ({ score: item.priority?.score || 0 })));
      map.getSource('ecotrack-hotspots')?.setData(pointCollection(hotspots, (item) => ({ reportCount: item.reportCount || 0, unresolvedCount: item.unresolvedCount || 0, averagePriority: item.averagePriority || 0, dominantCategory: item.dominantCategory || '' })));
      map.getSource('ecotrack-facilities')?.setData(pointCollection(facilities, (item) => ({ id: item.id, name: item.name, address: item.address || '', openingHours: item.openingHours || '', status: item.status || '', acceptedMaterials: item.acceptedMaterials || [] })));
      map.getSource('ecotrack-team-coverage')?.setData({ type: 'FeatureCollection', features: teamCoverage || [] });
    };
    if (map.isStyleLoaded()) update();
    else map.once('load', update);
  }, [reports, hotspots, facilities, teamCoverage]);

  if (failed) return <div className="flex h-[360px] flex-col items-center justify-center gap-3 rounded-panel border border-border-default bg-surface-muted p-5 text-center sm:h-[430px] lg:h-[520px]" role="alert"><p className="text-sm text-charcoal-700">{t('admin.mapUnavailable')}</p><button type="button" onClick={() => { setFailed(false); setMapError(false); setAttempt((value) => value + 1); onFallback?.(false); }} className="min-h-10 rounded-lg bg-forest-900 px-4 text-sm font-semibold text-white">{t('common.retry', 'Retry map')}</button></div>;
  const selected = selection?.item;
  return <div className="relative overflow-hidden rounded-panel border border-border-default bg-surface-muted shadow-card">
    <div ref={containerRef} className="h-[360px] w-full sm:h-[430px] lg:h-[520px]" aria-label={t('admin.mapTitle')} />
    {!mapLoaded && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center bg-surface-muted/90 text-sm font-medium text-charcoal-700">{t('admin.mapLoading')}</div>}
    {mapError && <div role="alert" className="absolute bottom-14 right-2 z-30 max-w-[calc(100%-1rem)] rounded-lg border border-amber-300 bg-surface/95 p-3 text-xs text-charcoal-800 shadow-card sm:bottom-16 sm:right-3"><p>{t('admin.mapTilesError')}</p><button type="button" className="mt-2 min-h-9 rounded-md bg-forest-900 px-3 font-semibold text-white" onClick={() => { setMapError(false); setAttempt((value) => value + 1); }}>{t('common.retry', 'Retry')}</button></div>}
    <div className="absolute left-2.5 top-2.5 z-10 flex flex-wrap rounded-lg border border-border-subtle bg-surface/95 p-1 shadow-card sm:left-3 sm:top-3" aria-label={t('admin.mapTitle')}>
      <button type="button" onClick={() => { setMode('2d'); setSelection(null); }} aria-pressed={mode === '2d'} className={`inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 text-xs font-semibold sm:px-3 ${mode === '2d' ? 'bg-charcoal-900 text-white' : 'text-charcoal-700 hover:bg-surface-muted'}`}><MapIcon size={14} aria-hidden="true" />2D</button>
      <button type="button" onClick={() => { setMode('3d'); setSelection(null); }} aria-pressed={mode === '3d'} className={`inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 text-xs font-semibold sm:px-3 ${mode === '3d' ? 'bg-charcoal-900 text-white' : 'text-charcoal-700 hover:bg-surface-muted'}`}><Box size={14} aria-hidden="true" />3D</button>
      <button type="button" onClick={() => mapRef.current?.easeTo({ pitch: mode === '3d' ? 54 : 0, bearing: mode === '3d' ? -18 : 0, duration: 500 })} className="ml-0.5 flex min-h-9 min-w-9 items-center justify-center rounded-md text-charcoal-600 hover:bg-surface-muted" aria-label={t('admin.mapResetOrientation', 'Reset map orientation')}><Compass size={14} aria-hidden="true" /></button>
      <span className="mx-1 my-1 w-px bg-border-subtle" aria-hidden="true" />
      <button type="button" onClick={() => { setReportView('markers'); setSelection(null); }} aria-pressed={reportView === 'markers'} className={`inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 text-xs font-semibold ${reportView === 'markers' ? 'bg-charcoal-900 text-white' : 'text-charcoal-700 hover:bg-surface-muted'}`}><MapPin size={14} aria-hidden="true" />{t('admin.mapMarkers','Markers')}</button>
      <button type="button" onClick={() => { setReportView('heatmap'); setSelection(null); }} aria-pressed={reportView === 'heatmap'} className={`inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 text-xs font-semibold ${reportView === 'heatmap' ? 'bg-charcoal-900 text-white' : 'text-charcoal-700 hover:bg-surface-muted'}`}><Flame size={14} aria-hidden="true" />{t('admin.mapHeatmap','Heatmap')}</button>
    </div>
    <WasteCategoryLegend className="absolute left-2.5 top-14 z-10 max-w-[min(96%,26rem)] sm:left-3" />
    <div className="absolute bottom-2.5 left-2.5 z-10 flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-border-subtle bg-surface/95 px-3 py-2 text-[10px] text-charcoal-700 shadow-card sm:bottom-3 sm:left-3 sm:text-xs">
      <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-700" />{t('admin.mapReportsLegend', 'Reports')}</span>
      <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-amber-600 bg-amber-300/30" />{t('analytics.hotspotsTitle', 'Hotspots')}</span>
      <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-emerald-700 bg-white" />{t('facilities.title', 'Drop-off sites')}</span>
    </div>
    {selection && <aside className="absolute bottom-14 left-2.5 right-2.5 z-20 rounded-xl border border-border-subtle bg-surface/95 p-4 shadow-card backdrop-blur-sm sm:bottom-3 sm:left-auto sm:right-3 sm:w-80">
      <button type="button" className="absolute right-2 top-2 rounded p-1 text-charcoal-500 hover:bg-surface-muted" onClick={() => setSelection(null)} aria-label={t('common.close')}><X size={15} /></button>
      {selection.type === 'report' && <><p className="pr-6 text-[10px] font-semibold uppercase tracking-[.16em] text-charcoal-500">{t('myReports.reportNumber', { id: selected.id })}</p><h3 className="mt-1 font-semibold text-charcoal-900">{selected.issueCategory?t(`issueCategories.${selected.issueCategory}`,selected.issueCategory):t(`categories.${selected.category}`, selected.category)}</h3><p className="mt-1 text-xs text-charcoal-600">{t(`status.${selected.status}`, selected.status)} · {t(`priority.${selected.priority?.level}`, selected.priority?.level || 'low')} ({selected.priority?.score || 0}/100)</p>{selected.assignedTeamName&&<p className="mt-1 text-xs text-charcoal-600">{t('workforce.team','Team')}: {selected.assignedTeamName} · {selected.assignedOrganizationName}</p>}<button type="button" onClick={() => onOpenReport(selected.id)} className="mt-3 min-h-10 w-full rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800">{t('admin.viewReport')}</button></>}
      {selection.type === 'hotspot' && <><p className="pr-6 text-[10px] font-semibold uppercase tracking-[.16em] text-amber-700">{t('analytics.hotspotsTitle', 'Hotspot')}</p><h3 className="mt-1 font-semibold text-charcoal-900">{selected.unresolvedCount} {t('intelligence.unresolvedReports', 'unresolved reports')}</h3><p className="mt-1 text-xs text-charcoal-600">{selected.reportCount} {t('intelligence.reports', 'reports')} · {selected.averagePriority}/100 · {t(`categories.${selected.dominantCategory}`, selected.dominantCategory)}</p></>}
      {selection.type === 'facility' && <><p className="pr-6 text-[10px] font-semibold uppercase tracking-[.16em] text-emerald-700">{t('facilities.title', 'Drop-off site')}</p><h3 className="mt-1 font-semibold text-charcoal-900">{selected.name}</h3>{selected.address && <p className="mt-1 text-xs text-charcoal-600">{selected.address}</p>}<p className="mt-1 text-xs text-charcoal-600">{t(`facilities.status.${selected.status}`, selected.status)}</p><p className="mt-2 text-xs font-medium text-charcoal-800">{t('facilities.acceptedMaterials', 'Accepted waste')}:</p><div className="mt-1 flex flex-wrap gap-1">{selected.acceptedMaterials.map((material) => { const category = getFacilityCategory(material); const color = category?.color || FACILITY_NEUTRAL_COLOR; return <span key={material} className="rounded-full px-2 py-1 text-[10px] font-semibold text-charcoal-900" style={{ backgroundColor: `${color}2b`, border: `1px solid ${color}` }}>{t(`categories.${material}`, material)}</span>; })}</div>{selected.openingHours && <p className="mt-2 text-xs text-charcoal-500">{selected.openingHours}</p>}<a className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${selected.latitude},${selected.longitude}`}>{t('facilities.getDirections', 'Get directions')}</a></>}
      {selection.type === 'team' && <><p className="pr-6 text-[10px] font-semibold uppercase tracking-[.16em] text-emerald-700">{t('workforce.coverageZones','Team coverage zone')}</p><h3 className="mt-1 font-semibold text-charcoal-900">{selected.teamName}</h3><p className="mt-1 text-xs text-charcoal-600">{selected.organizationName}</p></>}
    </aside>}
  </div>;
}
