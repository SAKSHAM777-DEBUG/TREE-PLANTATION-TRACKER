import L from 'leaflet';
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Ruler,
  Satellite,
  ShieldAlert,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PhotoCaptureField } from '../components/PhotoCaptureField';
import { useTracker } from '../context/TrackerContext';
import { SPECIES_CATALOG } from '../data/seedData';
import { SurvivalStatus, Zone } from '../types/tracker';
import { getTodayISO, isFutureDate, isValidCalendarDate } from '../utils/dateUtils';

function projectLatLngToMapXY(
  lat: number,
  lng: number,
  zone: Zone | undefined
): { mapX: number; mapY: number } {
  if (!zone) return { mapX: 50, mapY: 50 };
  const [[minLat, minLng], [maxLat, maxLng]] = zone.bounds;
  const latSpan = maxLat - minLat || 0.0012;
  const lngSpan = maxLng - minLng || 0.0015;
  const normLng = Math.min(0.92, Math.max(0.08, (lng - minLng) / lngSpan));
  const normLat = Math.min(0.92, Math.max(0.08, (maxLat - lat) / latSpan));
  const mapX = Number((zone.map_layout.x + normLng * zone.map_layout.w).toFixed(1));
  const mapY = Number((zone.map_layout.y + normLat * zone.map_layout.h).toFixed(1));
  return {
    mapX: Math.min(98, Math.max(2, mapX)),
    mapY: Math.min(98, Math.max(2, mapY)),
  };
}

export function AddTreePage() {
  const { zones, currentUser, isTagDuplicate, addTree, navigate } = useTracker();

  const [tag, setTag] = useState('');
  const [species, setSpecies] = useState('Neem');
  const [customSpecies, setCustomSpecies] = useState('');
  const initialZone = zones[0];
  const [zoneId, setZoneId] = useState(initialZone?.id || '');
  const [location, setLocation] = useState('');
  const [mapX, setMapX] = useState<number>(
    initialZone ? Math.round(initialZone.map_layout.x + initialZone.map_layout.w / 2) : 36
  );
  const [mapY, setMapY] = useState<number>(
    initialZone ? Math.round(initialZone.map_layout.y + initialZone.map_layout.h / 2) : 24
  );
  const [latInput, setLatInput] = useState<string>(
    String(initialZone?.center.lat ?? 27.6069)
  );
  const [lngInput, setLngInput] = useState<string>(
    String(initialZone?.center.lng ?? 77.5941)
  );
  const [pickerLayer, setPickerLayer] = useState<'satellite' | 'street'>('satellite');
  const [tileNotice, setTileNotice] = useState(false);

  const [plantedOn, setPlantedOn] = useState(getTodayISO());
  const [status, setStatus] = useState<SurvivalStatus>('Healthy');
  const [initialHeight, setInitialHeight] = useState('');
  const [initialTrunk, setInitialTrunk] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [photoCaption, setPhotoCaption] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateAlert, setDuplicateAlert] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pickerMapRef = useRef<HTMLDivElement | null>(null);
  const leafletPickerRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const zoneRef = useRef<Zone | undefined>(initialZone);

  const selectedZone = zones.find((item) => item.id === zoneId);
  zoneRef.current = selectedZone;

  const isVolunteer = currentUser.role === 'volunteer';

  const applyCoordsFromUser = useCallback(
    (nextLat: number, nextLng: number, targetZone?: Zone) => {
      const projected = projectLatLngToMapXY(
        nextLat,
        nextLng,
        targetZone ?? zoneRef.current
      );
      setMapX(projected.mapX);
      setMapY(projected.mapY);
    },
    []
  );

  useEffect(() => {
    if (!pickerMapRef.current || leafletPickerRef.current) return;

    const startLat = Number(latInput) || 27.6069;
    const startLng = Number(lngInput) || 77.5941;

    const map = L.map(pickerMapRef.current, {
      center: [startLat, startLng],
      zoom: 18,
      minZoom: 15,
      maxZoom: 20,
      zoomControl: true,
    });

    const marker = L.circleMarker([startLat, startLng], {
      radius: 9,
      color: '#FFFFFF',
      weight: 2.5,
      fillColor: '#16A34A',
      fillOpacity: 1,
    }).addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      setLatInput(String(nextLat));
      setLngInput(String(nextLng));
      applyCoordsFromUser(nextLat, nextLng);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy.coords;
        return copy;
      });
      marker.setLatLng([nextLat, nextLng]);
    });

    leafletPickerRef.current = map;
    markerRef.current = marker;
    setTimeout(() => map.invalidateSize(), 100);

    return () => {
      map.remove();
      leafletPickerRef.current = null;
      baseLayerRef.current = null;
      markerRef.current = null;
    };
    // Initialize once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyCoordsFromUser]);

  useEffect(() => {
    const map = leafletPickerRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }

    setTileNotice(false);
    let errorCount = 0;

    const url =
      pickerLayer === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      pickerLayer === 'satellite'
        ? '© Esri · GLA University'
        : '© OpenStreetMap contributors';

    const layer = L.tileLayer(url, {
      attribution,
      maxZoom: 20,
      maxNativeZoom: 19,
    });
    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 4) {
        setTileNotice(true);
      }
    });
    layer.addTo(map);
    baseLayerRef.current = layer;
  }, [pickerLayer]);

  useEffect(() => {
    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    if (
      latInput.trim() !== '' &&
      lngInput.trim() !== '' &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180
    ) {
      markerRef.current?.setLatLng([parsedLat, parsedLng]);
    }
  }, [latInput, lngInput]);

  const handleTagBlur = () => {
    const normalized = tag.trim().toUpperCase();
    setTag(normalized);
    if (normalized && isTagDuplicate(normalized)) {
      const msg = `Physical tag "${normalized}" already exists. Each campus tree must have a unique physical tag.`;
      setDuplicateAlert(msg);
      setFieldErrors((prev) => ({ ...prev, tag: msg }));
    } else {
      setDuplicateAlert(null);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy.tag;
        return copy;
      });
    }
  };

  const handleZoneChange = (nextZoneId: string) => {
    setZoneId(nextZoneId);
    const z = zones.find((item) => item.id === nextZoneId);
    if (z) {
      setMapX(Math.round(z.map_layout.x + z.map_layout.w / 2));
      setMapY(Math.round(z.map_layout.y + z.map_layout.h / 2));
      setLatInput(String(z.center.lat));
      setLngInput(String(z.center.lng));
      leafletPickerRef.current?.setView([z.center.lat, z.center.lng], 18);
    }
  };

  const handleManualCoordChange = (kind: 'lat' | 'lng', raw: string) => {
    if (kind === 'lat') setLatInput(raw);
    else setLngInput(raw);

    const nextLat = Number(kind === 'lat' ? raw : latInput);
    const nextLng = Number(kind === 'lng' ? raw : lngInput);
    if (
      raw.trim() !== '' &&
      Number.isFinite(nextLat) &&
      Number.isFinite(nextLng) &&
      nextLat >= -90 &&
      nextLat <= 90 &&
      nextLng >= -180 &&
      nextLng <= 180
    ) {
      applyCoordsFromUser(nextLat, nextLng);
      leafletPickerRef.current?.panTo([nextLat, nextLng]);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy.coords;
        return copy;
      });
    }
  };

  const handleUseMyGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('GPS geolocation is not supported by this browser.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(nextLat));
        setLngInput(String(nextLng));
        applyCoordsFromUser(nextLat, nextLng);
        markerRef.current?.setLatLng([nextLat, nextLng]);
        leafletPickerRef.current?.setView([nextLat, nextLng], 18);
        setFieldErrors((prev) => {
          const copy = { ...prev };
          delete copy.coords;
          return copy;
        });

        const insideCampus =
          nextLat >= 27.59 &&
          nextLat <= 27.62 &&
          nextLng >= 77.58 &&
          nextLng <= 77.61;
        setGpsStatus(
          insideCampus
            ? `GPS locked (±${Math.round(pos.coords.accuracy)} m) on GLA University campus.`
            : `GPS locked (±${Math.round(pos.coords.accuracy)} m). Pin is outside GLA campus bounds—adjust manually on the map if needed.`
        );
        setGpsLoading(false);
      },
      (err) => {
        setGpsStatus(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Click the satellite map directly to set coordinates.'
            : 'Unable to determine GPS position right now. Click the satellite map to drop the pin.'
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const errors: Record<string, string> = {};
    const normalizedTag = tag.trim().toUpperCase();
    setTag(normalizedTag);

    if (!normalizedTag) {
      errors.tag = 'Physical tag is required (e.g., GLA-NEEM-042).';
    } else if (
      normalizedTag.length < 2 ||
      normalizedTag.length > 40 ||
      !/^[A-Z0-9-]+$/.test(normalizedTag)
    ) {
      errors.tag =
        'Physical tag must be 2–40 characters using uppercase letters, digits, and hyphens only.';
    } else if (isTagDuplicate(normalizedTag)) {
      const msg = `Physical tag "${normalizedTag}" already exists in the campus register.`;
      errors.tag = msg;
      setDuplicateAlert(msg);
    }

    const finalSpecies =
      species === '__custom__' ? customSpecies.trim() : species;
    if (!finalSpecies) {
      errors.species = 'Please select or enter a tree species.';
    }

    if (!zoneId) {
      errors.zone_id = 'Campus zone is required.';
    }

    if (!isValidCalendarDate(plantedOn) || isFutureDate(plantedOn)) {
      errors.planted_on =
        'Plantation date must be a valid calendar date on or before today.';
    }

    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    if (
      latInput.trim() === '' ||
      lngInput.trim() === '' ||
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      errors.coords =
        'Enter valid campus coordinates or click on the map to drop the tree pin.';
    }

    const parsedHeight =
      initialHeight.trim() !== '' ? Number(initialHeight) : undefined;
    if (
      parsedHeight !== undefined &&
      (!Number.isFinite(parsedHeight) || parsedHeight < 1 || parsedHeight > 5000)
    ) {
      errors.initial_height_cm = 'Baseline height must be between 1 and 5000 cm.';
    }

    const parsedTrunk =
      initialTrunk.trim() !== '' ? Number(initialTrunk) : undefined;
    if (
      parsedTrunk !== undefined &&
      (!Number.isFinite(parsedTrunk) || parsedTrunk < 0.1 || parsedTrunk > 500)
    ) {
      errors.initial_trunk_cm =
        'Baseline trunk diameter must be between 0.1 and 500 cm.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError(null);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const res = await addTree({
        tag: normalizedTag,
        species: finalSpecies,
        zone_id: zoneId,
        location:
          location.trim() ||
          `${zones.find((z) => z.id === zoneId)?.name || 'Campus'} · Registered Spot`,
        map_x: mapX,
        map_y: mapY,
        lat: parsedLat,
        lng: parsedLng,
        planted_on: plantedOn,
        status,
        initial_height_cm: parsedHeight,
        initial_trunk_cm: parsedTrunk,
        photo_data_url: photoDataUrl,
        photo_caption: photoCaption,
      });

      if (!res.ok || !res.data) {
        if (res.field) {
          setFieldErrors({ [res.field]: res.error || 'Invalid input.' });
          if (res.field === 'tag') setDuplicateAlert(res.error || null);
          if (res.field === 'photo_data_url' || res.field === 'status') {
            setFormError(res.error || 'Invalid input.');
          }
        } else {
          setFormError(res.error || 'Could not register tree. Please check your entries.');
        }
        return;
      }

      navigate({ name: 'tree-details', treeId: res.data.id });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate({ name: 'trees' })}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Tree Map &amp; List</span>
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          Register a New Campus Tree
        </h1>
        <p className="text-sm sm:text-[15px] text-[var(--text-muted)] mt-1">
          Assign a unique physical tag, campus zone, plantation date, and capture an initial field photo.
        </p>
      </div>

      {/* Duplicate Tag Banner */}
      {duplicateAlert && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-4 py-3.5 text-sm text-red-900 dark:text-red-200"
        >
          <AlertOctagon className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">Duplicate Physical Tag Rejected</p>
            <p className="text-xs sm:text-sm text-red-800 dark:text-red-200 mt-0.5">
              {duplicateAlert} All your other entered details have been preserved—please update the Physical Tag field.
            </p>
          </div>
        </div>
      )}

      {/* General / Permission Submission Banner */}
      {formError && !duplicateAlert && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-4 py-3.5 text-sm text-red-900 dark:text-red-200"
        >
          <AlertOctagon className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-medium">{formError}</p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs p-5 sm:p-7 space-y-6"
      >
        {/* Core Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="tree-tag"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Physical Tag <span className="text-red-600">*</span>
            </label>
            <input
              id="tree-tag"
              type="text"
              required
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
                setDuplicateAlert(null);
                setFieldErrors((prev) => {
                  const copy = { ...prev };
                  delete copy.tag;
                  return copy;
                });
              }}
              onBlur={handleTagBlur}
              placeholder="e.g., GLA-ASHOKA-101"
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none ${
                fieldErrors.tag
                  ? 'border-red-500 bg-red-50/50 dark:bg-red-950/40 text-red-900 dark:text-red-200 focus:border-red-600'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]'
              }`}
            />
            <p className="text-xs text-[var(--text-muted)] mt-1.5">
              Auto-trimmed and uppercased. Try <span className="font-mono font-medium">GLA-NEEM-001</span> to test duplicate-tag rejection.
            </p>
            {fieldErrors.tag && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                {fieldErrors.tag}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="tree-species"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Species <span className="text-red-600">*</span>
            </label>
            <select
              id="tree-species"
              value={species}
              onChange={(e) => setSpecies(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {SPECIES_CATALOG.map((sp) => (
                <option key={sp.common} value={sp.common}>
                  {sp.common} ({sp.botanical})
                </option>
              ))}
              <option value="__custom__">Other Campus Species...</option>
            </select>
            {species === '__custom__' && (
              <input
                type="text"
                value={customSpecies}
                onChange={(e) => setCustomSpecies(e.target.value)}
                placeholder="Enter species common name"
                className="mt-2.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            )}
            {fieldErrors.species && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                {fieldErrors.species}
              </p>
            )}
          </div>
        </div>

        {/* Location & Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="tree-zone"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Campus Zone <span className="text-red-600">*</span>
            </label>
            <select
              id="tree-zone"
              value={zoneId}
              onChange={(e) => handleZoneChange(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tree-location"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Specific Spot Description
            </label>
            <input
              id="tree-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Academic Block A Lawn · East Gate"
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="tree-planted-on"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Plantation Date <span className="text-red-600">*</span>
            </label>
            <input
              id="tree-planted-on"
              type="date"
              required
              max={getTodayISO()}
              value={plantedOn}
              onChange={(e) => {
                setPlantedOn(e.target.value);
                setFieldErrors((prev) => {
                  const copy = { ...prev };
                  delete copy.planted_on;
                  return copy;
                });
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono focus:outline-none ${
                fieldErrors.planted_on
                  ? 'border-red-500 bg-red-50/50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]'
              }`}
            />
            {fieldErrors.planted_on && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                {fieldErrors.planted_on}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="tree-status"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Initial Survival Status
            </label>
            <select
              id="tree-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as SurvivalStatus)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="Healthy">Healthy</option>
              <option value="Needs Attention">Needs Attention</option>
              <option value="Critical">Critical</option>
              <option value="Deceased / Removed" disabled={isVolunteer}>
                Deceased / Removed {isVolunteer ? '(Gardener only)' : ''}
              </option>
            </select>
            {isVolunteer && (
              <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>Volunteers cannot register a tree as Deceased / Removed.</span>
              </p>
            )}
          </div>
        </div>

        {/* Click-to-Place Satellite GPS Coordinates */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Campus GPS Location (Click map to drop pin)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              <button
                type="button"
                onClick={handleUseMyGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-soft-border)] bg-[var(--accent-soft)] px-2.5 py-1 font-sans text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 disabled:opacity-55"
              >
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{gpsLoading ? 'Locating...' : 'Use My GPS'}</span>
              </button>
              <div
                className="inline-flex items-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-0.5 font-sans"
                role="group"
                aria-label="Picker map layer"
              >
                <button
                  type="button"
                  onClick={() => setPickerLayer('satellite')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                    pickerLayer === 'satellite'
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Satellite className="h-3 w-3" aria-hidden="true" />
                  <span>Satellite</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickerLayer('street')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                    pickerLayer === 'street'
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <MapIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Street</span>
                </button>
              </div>
              <label htmlFor="coord-lat">Lat:</label>
              <input
                id="coord-lat"
                type="number"
                step="0.00001"
                value={latInput}
                onChange={(e) => handleManualCoordChange('lat', e.target.value)}
                className="w-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
              />
              <label htmlFor="coord-lng">Lng:</label>
              <input
                id="coord-lng"
                type="number"
                step="0.00001"
                value={lngInput}
                onChange={(e) => handleManualCoordChange('lng', e.target.value)}
                className="w-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
              />
            </div>
          </div>

          {gpsStatus && (
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              {gpsStatus}
            </p>
          )}

          <div className="relative">
            <div
              ref={pickerMapRef}
              className="w-full h-56 rounded-xl border border-[var(--border-strong)] overflow-hidden z-0"
              aria-label="Click satellite map to pick GLA University tree GPS coordinates"
            />
            {tileNotice && (
              <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-2 rounded-lg bg-[var(--bg-surface)]/95 border border-amber-400 px-2.5 py-1.5 text-xs text-[var(--text-primary)] shadow-sm">
                <span>Imagery slow?</span>
                <button
                  type="button"
                  onClick={() =>
                    setPickerLayer(pickerLayer === 'satellite' ? 'street' : 'satellite')
                  }
                  className="font-semibold text-[var(--accent-text)] underline"
                >
                  Switch layer
                </button>
              </div>
            )}
          </div>
          {fieldErrors.coords && (
            <p className="text-xs font-semibold text-red-700 dark:text-red-400">
              {fieldErrors.coords}
            </p>
          )}
        </div>

        {/* Baseline Growth + Camera / Photo Upload */}
        <div className="space-y-5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Ruler className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Baseline Growth Measurements (Optional)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="initial-height"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Height (cm)
                </label>
                <input
                  id="initial-height"
                  type="number"
                  min={1}
                  max={5000}
                  value={initialHeight}
                  onChange={(e) => {
                    setInitialHeight(e.target.value);
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.initial_height_cm;
                      return copy;
                    });
                  }}
                  placeholder="e.g., 95"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm font-mono focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                {fieldErrors.initial_height_cm && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                    {fieldErrors.initial_height_cm}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="initial-trunk"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Trunk Diameter (cm)
                </label>
                <input
                  id="initial-trunk"
                  type="number"
                  step="0.1"
                  min={0.1}
                  max={500}
                  value={initialTrunk}
                  onChange={(e) => {
                    setInitialTrunk(e.target.value);
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.initial_trunk_cm;
                      return copy;
                    });
                  }}
                  placeholder="e.g., 1.8"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm font-mono focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                {fieldErrors.initial_trunk_cm && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
                    {fieldErrors.initial_trunk_cm}
                  </p>
                )}
              </div>
            </div>
          </div>

          <PhotoCaptureField
            photoDataUrl={photoDataUrl}
            onChangePhoto={setPhotoDataUrl}
            caption={photoCaption}
            onChangeCaption={setPhotoCaption}
            onError={(msg) =>
              setFieldErrors((prev) => {
                const next = { ...prev };
                if (msg) next.photo = msg;
                else delete next.photo;
                return next;
              })
            }
            label="Initial Registration Photo (Camera or Upload, ≤ 5 MB)"
          />
        </div>

        {/* Form Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => navigate({ name: 'trees' })}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-55 transition-colors"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Registering Tree...' : 'Register Tree'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
