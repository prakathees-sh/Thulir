import { memo, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { LocateFixed, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { parseManualCoordinates } from '../../services/reportDrafts.js';
import { filterMapCoordinates, isValidMapCoordinate } from '../../services/mapCoordinates.js';
import { getGeolocationErrorKind } from '../../services/mapErrors.js';

// Default center (neutral urban center; users click, drag, or use geolocation)
const DEFAULT_CENTER = [28.6139, 77.209];
const DEFAULT_ZOOM = 13;

function InvalidateMapSize() {
  const map = useMap();
  useEffect(() => {
    const resize = () => map.invalidateSize({ pan: false });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(map.getContainer());
    const frame = requestAnimationFrame(resize);
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); };
  }, [map]);
  return null;
}

function RecenterOnCoordinates({ latitude, longitude, zoom = 15 }) {
  const map = useMap();
  useEffect(() => {
    if (!isValidMapCoordinate(latitude, longitude)) return;
    map.setView([Number(latitude), Number(longitude)], Math.max(map.getZoom(), zoom), { animate: false });
  }, [map, latitude, longitude, zoom]);
  return null;
}

// Inline SVG pin avoids Vite asset-resolution issues with Leaflet's default PNG icons
const createPinIcon = () =>
  L.divIcon({
    className: 'ecotrack-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;background:#123c2d;border:3px solid #ffffff;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(18,60,45,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function RecenterOnChange({ target }) {
  const map = useMap();

  useEffect(() => {
    if (target) {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 15), {
        duration: reducedMotion ? 0 : 0.6,
      });
    }
  }, [map, target]);

  return null;
}

export function ReportLocationMap({ latitude, longitude, facilities = [] }) {
  const { t } = useTranslation();
  const pinIcon = useMemo(() => createPinIcon(), []);
  const siteIcon = useMemo(() => L.divIcon({ className:'ecotrack-site-marker', html:'<span style="display:block;width:16px;height:16px;border:3px solid white;border-radius:50%;background:#72917f;box-shadow:0 1px 5px #5558"></span>', iconSize:[16,16], iconAnchor:[8,8] }), []);
  const validPosition = isValidMapCoordinate(latitude, longitude);
  const position = validPosition ? [Number(latitude), Number(longitude)] : null;

  return (
    <div className="leaflet-map-frame overflow-hidden rounded-lg border border-border-default">
      {position ? <MapContainer
        center={position}
        zoom={15}
        scrollWheelZoom={false}
        className="h-64 w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <InvalidateMapSize />
        <RecenterOnCoordinates latitude={latitude} longitude={longitude} />
        <Marker position={position} icon={pinIcon} />
        <FitNearbyFacilities facilities={facilities} latitude={latitude} longitude={longitude} />
        {filterMapCoordinates(facilities).map((facility) => <Marker key={facility.id} position={[Number(facility.latitude),Number(facility.longitude)]} icon={siteIcon}><Popup><div className="min-w-44 space-y-1 text-xs"><b>{facility.name}</b><p>{facility.distanceKm?.toFixed(1)} km · {(facility.acceptedMaterials || []).join(', ')}</p><p>{facility.openingHours || 'Hours not verified'}</p><p>{facility.address}</p><a className="text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${facility.latitude},${facility.longitude}`}>Directions</a></div></Popup></Marker>)}
      </MapContainer> : <div className="flex h-64 items-center justify-center bg-surface-muted px-4 text-center text-sm text-charcoal-500" role="status">{t('locationPicker.invalidStoredCoords')}</div>}
    </div>
  );
}

function FitNearbyFacilities({ facilities, latitude, longitude }) {
  const map = useMap();
  useEffect(() => {
    const points = filterMapCoordinates(facilities || []);
    if (!points.length) return;
    const bounds = L.latLngBounds();
    bounds.extend([Number(latitude), Number(longitude)]);
    points.forEach((facility) => bounds.extend([Number(facility.latitude), Number(facility.longitude)]));
    map.fitBounds(bounds, { padding:[30,30], maxZoom:14 });
  }, [facilities, map, latitude, longitude]);
  return null;
}

function LocationPickerMap({
  latitude,
  longitude,
  onChange,
  error,
  errorId = 'location-picker-error',
  showManualCoordinates = true,
  defaultCenter = DEFAULT_CENTER,
}) {
  const { t } = useTranslation();
  const pinIcon = useMemo(() => createPinIcon(), []);
  const markerRef = useRef(null);

  const [isLocating, setIsLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const [manualLat, setManualLat] = useState(latitude ?? '');
  const [manualLng, setManualLng] = useState(longitude ?? '');
  const [tileError, setTileError] = useState(false);
  const [tileAttempt, setTileAttempt] = useState(0);

  useEffect(() => {
    setManualLat(latitude === null || latitude === undefined ? '' : Number(latitude).toFixed(6));
    setManualLng(longitude === null || longitude === undefined ? '' : Number(longitude).toFixed(6));
  }, [latitude, longitude]);

  const hasCoordinates = isValidMapCoordinate(latitude, longitude);

  const mapCenter = hasCoordinates
    ? [Number(latitude), Number(longitude)]
    : defaultCenter;

  const updateLocation = (lat, lng, shouldFly = false) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    onChange(roundedLat, roundedLng);
    setGeoNotice(null);
    if (shouldFly) {
      setFlyTarget({ latitude: roundedLat, longitude: roundedLng, stamp: Date.now() });
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoNotice(t('locationPicker.geoUnsupported'));
      return;
    }

    setIsLocating(true);
    setGeoNotice(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        updateLocation(position.coords.latitude, position.coords.longitude, true);
      },
      (geoError) => {
        setIsLocating(false);
        const kind = getGeolocationErrorKind(geoError.code, geoError);
        if (kind === 'denied') {
          setGeoNotice(t('locationPicker.geoDenied'));
        } else if (kind === 'timeout') {
          setGeoNotice(t('locationPicker.geoTimeout', 'Location request timed out. Try again or choose a point on the map.'));
        } else {
          setGeoNotice(t('locationPicker.geoUnavailable'));
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  };

  const applyManualCoordinates = () => {
    const coordinates = parseManualCoordinates(manualLat, manualLng);
    if (!coordinates) {
      setGeoNotice(t('locationPicker.invalidCoords'));
      return;
    }
    updateLocation(coordinates.latitude, coordinates.longitude, true);
  };

  const markerEvents = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker) {
          const { lat, lng } = marker.getLatLng();
          updateLocation(lat, lng, false);
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onChange]
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-charcoal-500">
          {t('locationPicker.instructions')}
        </p>
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={isLocating}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border-default bg-white px-3 py-2 text-xs font-medium text-brand-700 transition-colors hover:border-brand-600 hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
        >
          <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isLocating ? t('locationPicker.locating') : t('locationPicker.useMyLocation')}</span>
        </button>
      </div>

      <div role="region" aria-label={t('locationPicker.mapLabel')} className="leaflet-map-frame overflow-hidden rounded-lg border border-border-default">
        <MapContainer
          center={mapCenter}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom={true}
          className="h-72 w-full sm:h-80"
        >
          <TileLayer
            key={tileAttempt}
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{ tileerror: () => setTileError(true), load: () => setTileError(false) }}
          />
          <InvalidateMapSize />
          <RecenterOnCoordinates latitude={hasCoordinates ? latitude : null} longitude={hasCoordinates ? longitude : null} />
          <MapClickHandler onSelect={(lat, lng) => updateLocation(lat, lng, false)} />
          <RecenterOnChange target={flyTarget} />
          {hasCoordinates && (
            <Marker
              draggable={true}
              position={[Number(latitude), Number(longitude)]}
              icon={pinIcon}
              ref={markerRef}
              eventHandlers={markerEvents}
            />
          )}
        </MapContainer>
      </div>

      {tileError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"><span>{t('locationPicker.tileError')}</span><button type="button" onClick={() => { setTileError(false); setTileAttempt((value) => value + 1); }} className="min-h-9 rounded-md border border-amber-700 px-3 font-semibold">{t('common.retry', 'Retry')}</button></div>}

      {geoNotice && (
        <p role="status" aria-live="polite" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {geoNotice}
        </p>
      )}

      {/* Selected coordinates & optional manual entry */}
      <div className="rounded-lg border border-border-subtle bg-surface-muted/80 p-3.5">
        <div role="status" aria-live="polite" className="flex items-center gap-1.5 text-sm font-medium text-charcoal-800">
          <MapPin className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
          <span>
            {hasCoordinates
              ? t('locationPicker.selected', {
                  lat: Number(latitude).toFixed(6),
                  lng: Number(longitude).toFixed(6),
                })
              : t('locationPicker.noLocation')}
          </span>
        </div>

        {showManualCoordinates && <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label htmlFor="manual-lat" className="block text-[11px] font-medium text-charcoal-500">
              {t('locationPicker.latitude')}
            </label>
            <input
              id="manual-lat"
              type="text"
              inputMode="decimal"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              placeholder={t('locationPicker.latPlaceholder')}
              className="mt-1 block min-h-11 w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900 placeholder:text-charcoal-500 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700"
            />
          </div>
          <div>
            <label htmlFor="manual-lng" className="block text-[11px] font-medium text-charcoal-500">
              {t('locationPicker.longitude')}
            </label>
            <input
              id="manual-lng"
              type="text"
              inputMode="decimal"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              placeholder={t('locationPicker.lngPlaceholder')}
              className="mt-1 block min-h-11 w-full rounded-md border border-border-default bg-white px-3 py-2 text-sm text-charcoal-900 placeholder:text-charcoal-500 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={applyManualCoordinates}
              className="min-h-11 w-full rounded-md border border-border-default bg-white px-3 py-2 text-xs font-medium text-charcoal-700 transition-colors hover:border-brand-600 hover:text-brand-700"
            >
              {t('locationPicker.setCoordinates')}
            </button>
          </div>
        </div>}
      </div>

      {error && <p id={errorId} role="alert" className="text-sm text-red-800">{error}</p>}
    </div>
  );
}

export default memo(LocationPickerMap);
