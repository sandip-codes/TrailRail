import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import type { ThemeMode, UserProfile } from '../../data/accountStore';
import type { GalleryPhoto } from '../../data/trailData';
import {
  ROUTE_SAFETY_DISCLAIMER,
  computeRouteStats,
  getDifficultyBadgeStyle,
  getTrailStatusMeta,
  getVerificationMeta,
  type CheckpointKind,
  type CommunityTrailReport,
  type ElevationSample,
  type MapLayerId,
  type TrailCheckpoint,
  type TrailMapRecord,
  type TrailReportType,
} from '../../data/trailMapsData';
import {
  fetchTrailReportsForRoute,
  submitCloudTrailReport,
} from '../../services/trailMapsService';
import { trackFeatureEvent } from '../../services/analyticsService';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import {
  buildGeoJson,
  downloadCompleteTrekGuidePdf,
  downloadGeoJsonFile,
  downloadGpxFile,
  downloadIllustratedMapPng,
  downloadNavigationMapPdf,
  renderIllustratedMapSvgMarkup,
} from '../../utils/trailMapExports';
import {
  formatBytes,
  loadOfflineMaps,
  removeOfflineMapPackage,
  saveOfflineMapPackage,
  type OfflineSavedMap,
} from '../../utils/trailMapOffline';
import { ElevationProfileChart } from './ElevationProfileChart';
import { IllustratedTrailMap } from './IllustratedTrailMap';
import { InteractiveLeafletMap } from './InteractiveLeafletMap';
import { ALL_CHECKPOINT_KINDS, CHECKPOINT_KIND_META } from './checkpointMeta';

interface TrailMapsSectionProps {
  mapRecord: TrailMapRecord;
  themeMode: ThemeMode;
  currentUser: UserProfile | null;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenPhoto: (photo: GalleryPhoto) => void;
  onSelectSavedRoute?: (destinationId: string) => void;
  onOpenAdminMaps?: () => void;
  isAdmin?: boolean;
}

const MAP_LAYER_SESSION_KEY = 'trailrail_map_layer_session_v1';

const LAYERS: Array<{ id: MapLayerId; label: string; icon: string; offlineReady: boolean }> = [
  { id: 'terrain', label: 'Terrain (Default)', icon: 'terrain', offlineReady: false },
  { id: 'satellite', label: 'Satellite', icon: 'satellite_alt', offlineReady: false },
  { id: 'standard', label: 'Street / Standard', icon: 'public', offlineReady: false },
  { id: 'hybrid', label: 'Hybrid', icon: 'layers', offlineReady: false },
  { id: 'illustrated', label: 'Illustrated Guide', icon: 'map', offlineReady: true },
];

function isValidMapLayer(value: string | null): value is MapLayerId {
  return (
    value === 'terrain' ||
    value === 'satellite' ||
    value === 'standard' ||
    value === 'hybrid' ||
    value === 'illustrated'
  );
}

function loadSessionMapLayer(): MapLayerId {
  try {
    const saved = window.sessionStorage?.getItem(MAP_LAYER_SESSION_KEY) ?? null;
    if (isValidMapLayer(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'terrain';
}

const REPORT_TYPES: Array<{ id: TrailReportType; label: string; icon: string }> = [
  { id: 'condition', label: 'Trail Condition', icon: 'hiking' },
  { id: 'closure', label: 'Temporary Closure', icon: 'block' },
  { id: 'damage', label: 'Damaged Trail', icon: 'landslide' },
  { id: 'weather', label: 'Weather Observation', icon: 'cloud' },
  { id: 'checkpoint', label: 'Checkpoint Update', icon: 'pin_drop' },
  { id: 'photo', label: 'Recent Trail Photo', icon: 'photo_camera' },
];

export function TrailMapsSection({
  mapRecord,
  themeMode,
  currentUser,
  onOpenAuth,
  onOpenPhoto,
  onSelectSavedRoute,
  onOpenAdminMaps,
  isAdmin = false,
}: TrailMapsSectionProps) {
  const [layer, setLayer] = useState<MapLayerId>(() => loadSessionMapLayer());
  const selectMapLayer = (nextLayer: MapLayerId) => {
    setLayer(nextLayer);
    try {
      window.sessionStorage?.setItem(MAP_LAYER_SESSION_KEY, nextLayer);
    } catch {
      // Ignore storage access errors
    }
  };
  const [visibleKinds, setVisibleKinds] = useState<Set<CheckpointKind>>(
    () => new Set(ALL_CHECKPOINT_KINDS),
  );
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string | null>(
    mapRecord.checkpoints[0]?.id ?? null,
  );
  const [hoveredSample, setHoveredSample] = useState<ElevationSample | null>(null);
  const [pickedCoord, setPickedCoord] = useState<{
    lat: number;
    lng: number;
    source: string;
  } | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  // Download feedback
  const [busyDownload, setBusyDownload] = useState<string | null>(null);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);

  // Offline saved packages
  const [offlineMaps, setOfflineMaps] = useState<OfflineSavedMap[]>(() => loadOfflineMaps());
  const [showOfflinePanel, setShowOfflinePanel] = useState(false);
  const [offlineFeedback, setOfflineFeedback] = useState<string | null>(null);

  // Community trail reports (moderated)
  const [reports, setReports] = useState<CommunityTrailReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportType, setReportType] = useState<TrailReportType>('condition');
  const [reportCheckpoint, setReportCheckpoint] = useState('');
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportSummary, setReportSummary] = useState('');
  const [reportPhoto, setReportPhoto] = useState<string>('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  // Use offline saved copy transparently when device has no internet
  const savedForCurrent = useMemo(
    () =>
      offlineMaps.find(
        (m) => m.routeId === mapRecord.routeId || m.destinationId === mapRecord.destinationId,
      ) ?? null,
    [offlineMaps, mapRecord.routeId, mapRecord.destinationId],
  );
  const activeMap = !isOnline && savedForCurrent ? savedForCurrent.record : mapRecord;

  useEffect(() => {
    setSelectedCheckpointId(activeMap.checkpoints[0]?.id ?? null);
    setHoveredSample(null);
    setPickedCoord(null);
    setReportCheckpoint(activeMap.checkpoints[0]?.name ?? '');
    setReportNotice(null);
    setDownloadMessage(null);
    setOfflineFeedback(null);
    trackFeatureEvent('trail_map_view', {
      destId: activeMap.destinationId,
      route: 'destination',
      cooldownMs: 15_000,
    });
  }, [activeMap.routeId, activeMap.destinationId]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  // Load approved community reports (+ current user's own pending reports)
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    setReportsLoading(true);
    void fetchTrailReportsForRoute(activeMap.routeId, currentUser?.id ?? null)
      .then((rows) => {
        if (!cancelled) setReports(rows);
      })
      .catch(() => {
        // Keep current list quietly if offline/unavailable
      })
      .finally(() => {
        if (!cancelled) setReportsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeMap.routeId, currentUser?.id, isOnline]);

  const stats = useMemo(() => computeRouteStats(activeMap), [activeMap]);
  const presentKinds = useMemo(
    () => ALL_CHECKPOINT_KINDS.filter((k) => activeMap.checkpoints.some((cp) => cp.kind === k)),
    [activeMap.checkpoints],
  );
  const selectedCheckpoint = useMemo(
    () =>
      activeMap.checkpoints.find((cp) => cp.id === selectedCheckpointId) ??
      activeMap.checkpoints[0] ??
      null,
    [activeMap.checkpoints, selectedCheckpointId],
  );
  const selectedIndex = useMemo(
    () =>
      selectedCheckpoint
        ? activeMap.checkpoints.findIndex((cp) => cp.id === selectedCheckpoint.id)
        : -1,
    [activeMap.checkpoints, selectedCheckpoint],
  );

  const diffStyle = getDifficultyBadgeStyle(activeMap.difficulty);
  const statusMeta = getTrailStatusMeta(activeMap.trailStatus);
  const verMeta = getVerificationMeta(activeMap.verificationLevel);

  const handleToggleKind = (kind: CheckpointKind) => {
    setVisibleKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        if (next.size > 1) next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  };

  const handleSelectCheckpoint = (cp: TrailCheckpoint) => {
    setSelectedCheckpointId(cp.id);
    if (cp.gpsVerified) {
      setPickedCoord({ lat: cp.lat, lng: cp.lng, source: cp.name });
    }
  };

  const copyCoordinates = async (lat: number, lng: number, key: string) => {
    const formatted = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedLabel(key);
      window.setTimeout(() => setCopiedLabel(null), 1800);
    } catch {
      setCopiedLabel(null);
    }
  };

  const runDownload = async (id: string, label: string, task: () => void | Promise<void>) => {
    setBusyDownload(id);
    setDownloadMessage(null);
    try {
      await task();
      setDownloadMessage(`${label} download started.`);
      trackFeatureEvent('trail_map_download', {
        destId: activeMap.destinationId,
        route: 'destination',
        detail: id,
        cooldownMs: 3000,
      });
    } catch {
      setDownloadMessage(`Could not generate ${label}. Please try again.`);
    } finally {
      setBusyDownload(null);
    }
  };

  const handleToggleOfflineSave = () => {
    setOfflineFeedback(null);
    if (savedForCurrent) {
      setOfflineMaps(removeOfflineMapPackage(savedForCurrent.routeId));
      setOfflineFeedback('Removed from this device’s offline maps.');
      return;
    }
    const geoJson = buildGeoJson(activeMap);
    const svg = renderIllustratedMapSvgMarkup(activeMap, { theme: 'print' });
    const res = saveOfflineMapPackage(activeMap, geoJson, svg);
    if (res.ok && res.saved) {
      setOfflineMaps(loadOfflineMaps());
      setOfflineFeedback(
        `Saved offline (${formatBytes(res.saved.sizeBytes)}). Illustrated map, checkpoints, elevation & exports work without internet.`,
      );
    } else {
      setOfflineFeedback(res.error ?? 'Could not save offline map.');
    }
  };

  const handleReportPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 960, 0.78, 215000);
      setReportPhoto(dataUrl);
    } catch {
      setReportNotice('Could not process the selected photograph. Try a smaller JPEG or PNG.');
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth('login');
      return;
    }
    if (!reportSummary.trim()) {
      setReportNotice('Please describe your observation before submitting.');
      return;
    }
    setReportBusy(true);
    setReportNotice(null);
    try {
      const created = await submitCloudTrailReport({
        routeId: activeMap.routeId,
        destinationName: activeMap.name,
        authorId: currentUser.id,
        authorName: currentUser.displayName,
        authorHandle: currentUser.handle,
        reportType,
        checkpointName: reportCheckpoint,
        observedDate: reportDate,
        summary: reportSummary,
        photoUrl: reportPhoto || undefined,
      });
      setReports((prev) => [created, ...prev]);
      setReportSummary('');
      setReportPhoto('');
      setShowReportForm(false);
      setReportNotice(
        'Thank you! Your report has been saved as Pending Moderation and is visible only to you until a TrailRail moderator reviews it.',
      );
    } catch {
      setReportNotice(
        'Could not submit your trail report right now. Please check your internet connection and try again.',
      );
    } finally {
      setReportBusy(false);
    }
  };

  const totalOfflineBytes = useMemo(
    () => offlineMaps.reduce((sum, item) => sum + item.sizeBytes, 0),
    [offlineMaps],
  );

  const renderMapViewport = (fullscreenMode: boolean) => {
    if (!stats.hasCoordinates) {
      return (
        <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-low p-gutter-xl text-center flex flex-col items-center gap-3 min-h-[320px] justify-center">
          <span className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              location_off
            </span>
          </span>
          <h3 className="font-headline text-headline-sm text-on-surface">
            Navigation data not yet verified
          </h3>
          <p className="font-body text-body-md text-on-surface-variant max-w-xl">
            Verified GPS coordinates and route geometry have not been added for {activeMap.name}{' '}
            yet. TrailRail never displays fabricated routes or invented checkpoints.
          </p>
        </div>
      );
    }

    if (layer === 'illustrated') {
      return (
        <IllustratedTrailMap
          map={activeMap}
          themeMode={themeMode}
          visibleKinds={visibleKinds}
          selectedCheckpointId={selectedCheckpoint?.id ?? null}
          hoveredSample={hoveredSample}
          onSelectCheckpoint={handleSelectCheckpoint}
          onPickCoordinate={setPickedCoord}
          onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
          isFullscreen={fullscreenMode}
        />
      );
    }

    return (
      <InteractiveLeafletMap
        map={activeMap}
        layer={layer}
        visibleKinds={visibleKinds}
        selectedCheckpointId={selectedCheckpoint?.id ?? null}
        hoveredSample={hoveredSample}
        isOnline={isOnline}
        onSelectCheckpoint={handleSelectCheckpoint}
        onPickCoordinate={setPickedCoord}
        onSwitchToIllustrated={() => selectMapLayer('illustrated')}
        onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
        isFullscreen={fullscreenMode}
      />
    );
  };

  return (
    <section
      id="trail-maps"
      aria-labelledby="trail-maps-heading"
      className="bg-surface border-t border-outline-variant py-section"
    >
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
        {/* 1. TOP OVERVIEW & ROUTE STATUS HEADER */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-body text-label-sm uppercase tracking-wider text-primary font-semibold">
                Trail Maps &amp; Navigation
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-body text-label-sm ${diffStyle.bg} ${diffStyle.text} ${diffStyle.border}`}
              >
                {activeMap.difficulty}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-body text-label-sm ${verMeta.className}`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {verMeta.icon}
                </span>
                {verMeta.label}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-body text-label-sm ${statusMeta.className}`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {statusMeta.icon}
                </span>
                {statusMeta.label}
              </span>
            </div>
            <h2
              id="trail-maps-heading"
              className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface"
            >
              {activeMap.name} — Trail Map
            </h2>
            <p className="font-body text-body-md text-on-surface-variant max-w-3xl">
              {activeMap.region}, {activeMap.state} • {activeMap.routeType} • Last verified{' '}
              <span className="font-mono text-on-surface font-medium">
                {activeMap.lastVerifiedDate}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleOfflineSave}
              aria-pressed={Boolean(savedForCurrent)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-md border font-body text-label-lg transition-colors cursor-pointer ${
                savedForCurrent
                  ? 'bg-primary text-on-primary border-primary hover:bg-primary-container'
                  : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
              }`}
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                {savedForCurrent ? 'offline_pin' : 'download_for_offline'}
              </span>
              <span>{savedForCurrent ? 'Saved for Offline' : 'Save for Offline'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOfflinePanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-label-sm hover:border-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                folder_zip
              </span>
              <span>Offline Library ({offlineMaps.length})</span>
            </button>
            {isAdmin && onOpenAdminMaps && (
              <button
                type="button"
                onClick={onOpenAdminMaps}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-outline-variant bg-secondary-container text-on-secondary-container font-body text-label-sm hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  edit_location_alt
                </span>
                <span>Manage Maps</span>
              </button>
            )}
          </div>
        </div>

        {/* Status warning banner when caution / closed / maintenance or offline */}
        {(activeMap.trailStatus !== 'advisory_required' || !isOnline || offlineFeedback) && (
          <div className="flex flex-col gap-2">
            {activeMap.trailStatus !== 'advisory_required' && (
              <div className="rounded-md border border-[#A62626]/40 bg-[#A62626]/10 px-4 py-3 flex items-start gap-2.5 text-body-sm text-on-surface">
                <span className="material-symbols-outlined text-error text-xl shrink-0" aria-hidden="true">
                  {statusMeta.icon}
                </span>
                <div>
                  <strong className="font-semibold">{statusMeta.label}: </strong>
                  <span>{activeMap.statusNote || 'Confirm current access with local authorities before travelling.'}</span>
                </div>
              </div>
            )}
            {!isOnline && (
              <div className="rounded-md border border-outline-variant bg-secondary-container text-on-secondary-container px-4 py-2.5 flex items-center gap-2 text-body-sm">
                <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
                  wifi_off
                </span>
                <span>
                  {savedForCurrent
                    ? `Viewing your offline saved package from ${savedForCurrent.savedAtLabel}. Illustrated map, checkpoints, elevation profile, and GPX/PNG/PDF exports remain available.`
                    : 'You appear to be offline. Switch to Illustrated View to inspect built-in route waypoints.'}
                </span>
              </div>
            )}
            {offlineFeedback && (
              <div className="rounded-md border border-outline-variant bg-surface-container-low px-4 py-2 text-body-sm text-on-surface flex items-center justify-between gap-2">
                <span>{offlineFeedback}</span>
                <button
                  type="button"
                  onClick={() => setOfflineFeedback(null)}
                  className="text-on-surface-variant hover:text-on-surface text-label-sm cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Offline Library & Capabilities Matrix */}
        {showOfflinePanel && (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-headline text-title-md text-on-surface">
                  Offline Map Accessibility
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  TrailRail saves your illustrated topographic map, route geometry (GeoJSON),
                  checkpoints, elevation data, and safety notes locally without scraping third-party
                  raster map tiles—staying compliant with OpenStreetMap, OpenTopoMap, and Esri terms
                  of service.
                </p>
              </div>
              <span className="font-mono text-label-sm text-on-surface-variant">
                Used: {formatBytes(totalOfflineBytes)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-body-sm">
              <div className="rounded-md bg-surface-container-low p-3.5 border border-outline-variant/60">
                <p className="font-body text-label-lg text-primary mb-1.5 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    check_circle
                  </span>
                  Available Offline (Once Saved)
                </p>
                <ul className="space-y-1 text-on-surface-variant">
                  <li>• Vector illustrated topographic map with zoom &amp; pan</li>
                  <li>• Saved trekking corridor, GPS coordinates &amp; checkpoints</li>
                  <li>• Interactive elevation profile &amp; stage statistics</li>
                  <li>• Route difficulty, safety warnings &amp; exit points</li>
                  <li>• GPX, GeoJSON, PNG &amp; PDF downloads</li>
                </ul>
              </div>
              <div className="rounded-md bg-surface-container-low p-3.5 border border-outline-variant/60">
                <p className="font-body text-label-lg text-on-surface mb-1.5 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
                    wifi
                  </span>
                  Requires Internet Connection
                </p>
                <ul className="space-y-1 text-on-surface-variant">
                  <li>• Live Standard (OpenStreetMap), Terrain &amp; Satellite tiles</li>
                  <li>• Fetching new community trail condition reports</li>
                  <li>• Submitting trail updates or admin map changes</li>
                  <li>• For offline basemap tiles on the trail, import the downloaded GPX into OsmAnd, Gaia GPS, or Organic Maps.</li>
                </ul>
              </div>
            </div>

            {offlineMaps.length > 0 ? (
              <div className="flex flex-col gap-2">
                <span className="font-body text-label-sm text-on-surface-variant">
                  Saved on this browser
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {offlineMaps.map((pkg) => (
                    <div
                      key={pkg.routeId}
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-body text-label-lg text-on-surface truncate">
                          {pkg.name}
                        </p>
                        <p className="font-body text-label-sm text-on-surface-variant">
                          Saved {pkg.savedAtLabel} • {formatBytes(pkg.sizeBytes)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {onSelectSavedRoute && pkg.destinationId !== activeMap.destinationId && (
                          <button
                            type="button"
                            onClick={() => onSelectSavedRoute(pkg.destinationId)}
                            className="px-2 py-1 rounded bg-primary text-on-primary text-label-sm cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setOfflineMaps(removeOfflineMapPackage(pkg.routeId))}
                          aria-label={`Remove ${pkg.name} from offline maps`}
                          className="p-1 rounded text-on-surface-variant hover:text-error cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-base" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="font-body text-body-sm text-on-surface-variant italic">
                No routes saved offline yet. Click “Save for Offline” above to store {activeMap.name}{' '}
                before heading into the mountains.
              </p>
            )}
          </div>
        )}

        {/* 2. LAYER SELECTOR & GPS COORDINATE READOUT TOOLBAR */}
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Map viewing layer"
            >
              {LAYERS.map((item) => {
                const active = layer === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => selectMapLayer(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-body text-label-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {pickedCoord ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-surface-container-low border border-outline-variant text-label-sm">
                <span className="material-symbols-outlined text-base text-primary" aria-hidden="true">
                  my_location
                </span>
                <span className="font-mono text-on-surface tabular-nums">
                  {pickedCoord.lat.toFixed(5)}°N, {pickedCoord.lng.toFixed(5)}°E
                </span>
                <span className="text-on-surface-variant hidden md:inline">
                  ({pickedCoord.source})
                </span>
                <button
                  type="button"
                  onClick={() => void copyCoordinates(pickedCoord.lat, pickedCoord.lng, 'bar')}
                  className="text-primary hover:underline font-body font-semibold cursor-pointer"
                >
                  {copiedLabel === 'bar' ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : (
              <span className="font-body text-label-sm text-on-surface-variant hidden md:inline">
                Click any checkpoint marker or map point to inspect GPS coordinates
              </span>
            )}
          </div>

          {/* Checkpoint category filters */}
          {presentKinds.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-outline-variant/60">
              <span className="font-body text-label-sm text-on-surface-variant mr-1">Markers:</span>
              {presentKinds.map((kind) => {
                const meta = CHECKPOINT_KIND_META[kind];
                const on = visibleKinds.has(kind);
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={on}
                    onClick={() => handleToggleKind(kind)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-body text-label-sm transition-opacity cursor-pointer ${
                      on
                        ? 'bg-surface-container-low border-outline-variant text-on-surface'
                        : 'bg-transparent border-outline-variant/40 text-on-surface-variant opacity-50'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <span>{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. CENTRAL MAP STAGE */}
          {renderMapViewport(false)}

          <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm font-body text-on-surface-variant px-1">
            <span>Data source: {activeMap.dataSource}</span>
            <span>{activeMap.distanceNote}</span>
          </div>
        </div>

        {/* 4. DOWNLOADABLE TRAIL MAPS BAR */}
        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-headline-sm text-on-surface">
                Download Trail Maps &amp; GPS Data
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Genuine ready-to-save files generated directly from this route’s data for printing,
                mobile viewing, or GPS apps.
              </p>
            </div>
            <div className="flex items-center gap-3">
              {stats.hasCoordinates && (
                <button
                  type="button"
                  onClick={() =>
                    void runDownload('geojson', 'GeoJSON route', () => downloadGeoJsonFile(activeMap))
                  }
                  className="font-body text-label-sm text-primary hover:underline cursor-pointer"
                >
                  Export GeoJSON
                </button>
              )}
              {activeMap.customPdfGuideUrl && (
                <a
                  href={activeMap.customPdfGuideUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-body text-label-sm text-primary hover:underline inline-flex items-center gap-1"
                >
                  <span>Official Attached PDF</span>
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              disabled={!stats.hasCoordinates || busyDownload !== null}
              onClick={() =>
                void runDownload('png', 'Illustrated Map (PNG)', () =>
                  downloadIllustratedMapPng(activeMap),
                )
              }
              className="flex items-center gap-3 px-4 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 transition-colors text-left cursor-pointer"
            >
              <span className="material-symbols-outlined text-2xl shrink-0" aria-hidden="true">
                image
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-body text-label-lg leading-tight">
                  {busyDownload === 'png' ? 'Generating PNG…' : 'Download Illustrated Map'}
                </span>
                <span className="font-body text-label-sm opacity-85">High-res PNG (2400×1500)</span>
              </span>
            </button>

            <button
              type="button"
              disabled={!stats.hasCoordinates || busyDownload !== null}
              onClick={() =>
                void runDownload('navpdf', 'Navigation Map (PDF)', () =>
                  downloadNavigationMapPdf(activeMap),
                )
              }
              className="flex items-center gap-3 px-4 py-3 rounded-md bg-secondary text-on-secondary hover:opacity-90 disabled:opacity-50 transition-opacity text-left cursor-pointer"
            >
              <span className="material-symbols-outlined text-2xl shrink-0" aria-hidden="true">
                picture_as_pdf
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-body text-label-lg leading-tight">
                  {busyDownload === 'navpdf' ? 'Building PDF…' : 'Download Navigation Map (PDF)'}
                </span>
                <span className="font-body text-label-sm opacity-85">Printable A4 landscape</span>
              </span>
            </button>

            <button
              type="button"
              disabled={!stats.hasCoordinates || busyDownload !== null}
              onClick={() =>
                void runDownload('gpx', 'GPS Route (GPX)', () => downloadGpxFile(activeMap))
              }
              className="flex items-center gap-3 px-4 py-3 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-primary disabled:opacity-50 transition-colors text-left cursor-pointer"
            >
              <span className="material-symbols-outlined text-2xl text-primary shrink-0" aria-hidden="true">
                route
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-body text-label-lg leading-tight">
                  Download GPS Route (GPX)
                </span>
                <span className="font-body text-label-sm text-on-surface-variant">
                  GPX 1.1 for GPS apps
                </span>
              </span>
            </button>

            <button
              type="button"
              disabled={busyDownload !== null}
              onClick={() =>
                void runDownload('guidepdf', 'Complete Trek Guide (PDF)', () =>
                  downloadCompleteTrekGuidePdf(activeMap),
                )
              }
              className="flex items-center gap-3 px-4 py-3 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-primary disabled:opacity-50 transition-colors text-left cursor-pointer"
            >
              <span className="material-symbols-outlined text-2xl text-secondary shrink-0" aria-hidden="true">
                menu_book
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-body text-label-lg leading-tight">
                  {busyDownload === 'guidepdf' ? 'Building Guide…' : 'Download Complete Trek Guide'}
                </span>
                <span className="font-body text-label-sm text-on-surface-variant">
                  3-page PDF w/ checkpoints
                </span>
              </span>
            </button>
          </div>

          {downloadMessage && (
            <p className="font-body text-label-sm text-primary" role="status">
              {downloadMessage}
            </p>
          )}
        </div>

        {/* 5. INTERACTIVE ELEVATION PROFILE */}
        <ElevationProfileChart
          map={activeMap}
          stats={stats}
          selectedCheckpointId={selectedCheckpoint?.id ?? null}
          hoveredSample={hoveredSample}
          onHoverSample={setHoveredSample}
          onSelectCheckpoint={handleSelectCheckpoint}
        />

        {/* 6. CHECKPOINTS DIRECTORY + DETAIL CARD */}
        {activeMap.checkpoints.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Ordered Checkpoint List */}
            <div className="lg:col-span-5 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md flex flex-col gap-2">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-outline-variant/60">
                <h3 className="font-headline text-title-md text-on-surface">
                  Route Checkpoints ({activeMap.checkpoints.length})
                </h3>
                <span className="font-body text-label-sm text-on-surface-variant">
                  Select to inspect
                </span>
              </div>
              <ol className="flex flex-col gap-1.5 max-h-[430px] overflow-y-auto pr-1">
                {activeMap.checkpoints.map((cp, idx) => {
                  const meta = CHECKPOINT_KIND_META[cp.kind];
                  const active = selectedCheckpoint?.id === cp.id;
                  const cumKm = stats.checkpointCumulativeKm[cp.id];
                  return (
                    <li key={cp.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectCheckpoint(cp)}
                        aria-current={active ? 'true' : undefined}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-secondary-container/70 border-primary text-on-surface'
                            : 'bg-surface-container-low/60 border-transparent hover:border-outline-variant text-on-surface'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[#FAF7F0]"
                          style={{ backgroundColor: meta.color }}
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {meta.icon}
                          </span>
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="font-body text-label-lg block truncate">
                            {idx + 1}. {cp.name}
                          </span>
                          <span className="font-body text-label-sm text-on-surface-variant block truncate">
                            {meta.shortLabel}
                            {cp.distanceFromPrevKm ? ` • +${cp.distanceFromPrevKm} km` : ''}
                            {typeof cumKm === 'number' && idx > 0 ? ` (${cumKm.toFixed(1)} km)` : ''}
                          </span>
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant tabular-nums shrink-0">
                          {typeof cp.elevationM === 'number'
                            ? `${cp.elevationM.toLocaleString('en-IN')} m`
                            : '—'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Active Checkpoint Information Card */}
            {selectedCheckpoint && (
              <article className="lg:col-span-7 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      className="w-11 h-11 rounded-md flex items-center justify-center shrink-0 text-[#FAF7F0]"
                      style={{ backgroundColor: CHECKPOINT_KIND_META[selectedCheckpoint.kind].color }}
                    >
                      <span className="material-symbols-outlined text-xl" aria-hidden="true">
                        {CHECKPOINT_KIND_META[selectedCheckpoint.kind].icon}
                      </span>
                    </span>
                    <div>
                      <span className="font-body text-label-sm text-on-surface-variant">
                        Checkpoint {selectedIndex + 1} of {activeMap.checkpoints.length} •{' '}
                        {CHECKPOINT_KIND_META[selectedCheckpoint.kind].label}
                      </span>
                      <h3 className="font-headline text-headline-md text-on-surface">
                        {selectedCheckpoint.name}
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {selectedCheckpoint.location}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedIndex <= 0}
                      onClick={() =>
                        handleSelectCheckpoint(activeMap.checkpoints[selectedIndex - 1])
                      }
                      aria-label="Previous checkpoint"
                      className="w-8 h-8 rounded-md border border-outline-variant flex items-center justify-center text-on-surface hover:border-primary disabled:opacity-35 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        chevron_left
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedIndex >= activeMap.checkpoints.length - 1}
                      onClick={() =>
                        handleSelectCheckpoint(activeMap.checkpoints[selectedIndex + 1])
                      }
                      aria-label="Next checkpoint"
                      className="w-8 h-8 rounded-md border border-outline-variant flex items-center justify-center text-on-surface hover:border-primary disabled:opacity-35 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        chevron_right
                      </span>
                    </button>
                  </div>
                </div>

                {/* Checkpoint metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-md bg-surface-container-low px-3 py-2">
                    <span className="font-body text-label-sm text-on-surface-variant block">
                      Elevation
                    </span>
                    <span className="font-mono text-title-md text-on-surface tabular-nums">
                      {typeof selectedCheckpoint.elevationM === 'number'
                        ? `~${selectedCheckpoint.elevationM.toLocaleString('en-IN')} m`
                        : 'Unavailable'}
                    </span>
                  </div>
                  <div className="rounded-md bg-surface-container-low px-3 py-2">
                    <span className="font-body text-label-sm text-on-surface-variant block">
                      From Previous
                    </span>
                    <span className="font-mono text-title-md text-on-surface tabular-nums">
                      {selectedCheckpoint.distanceFromPrevKm === 0
                        ? 'Trailhead'
                        : typeof selectedCheckpoint.distanceFromPrevKm === 'number'
                          ? `~${selectedCheckpoint.distanceFromPrevKm} km`
                          : 'Unverified'}
                    </span>
                  </div>
                  <div className="rounded-md bg-surface-container-low px-3 py-2">
                    <span className="font-body text-label-sm text-on-surface-variant block">
                      Walking Time
                    </span>
                    <span className="font-body text-body-sm font-semibold text-on-surface">
                      {selectedCheckpoint.durationFromPrev || 'Not recorded'}
                    </span>
                  </div>
                  <div className="rounded-md bg-surface-container-low px-3 py-2">
                    <span className="font-body text-label-sm text-on-surface-variant block">
                      GPS Coordinates
                    </span>
                    {selectedCheckpoint.gpsVerified ? (
                      <button
                        type="button"
                        onClick={() =>
                          void copyCoordinates(
                            selectedCheckpoint.lat,
                            selectedCheckpoint.lng,
                            'cp',
                          )
                        }
                        className="font-mono text-label-sm text-primary hover:underline text-left tabular-nums cursor-pointer"
                        title="Click to copy GPS coordinates"
                      >
                        {copiedLabel === 'cp'
                          ? 'Copied!'
                          : `${selectedCheckpoint.lat.toFixed(4)}°N, ${selectedCheckpoint.lng.toFixed(4)}°E`}
                      </button>
                    ) : (
                      <span className="font-body text-label-sm text-on-surface-variant">
                        Not yet verified
                      </span>
                    )}
                  </div>
                </div>

                <p className="font-body text-body-md text-on-surface text-pretty">
                  {selectedCheckpoint.description}
                </p>

                {selectedCheckpoint.photoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPhoto({
                        id: selectedCheckpoint.id,
                        image: selectedCheckpoint.photoUrl!,
                        alt: `${selectedCheckpoint.name} on ${activeMap.name}`,
                        handle: '@trailrail',
                        locationLabel: selectedCheckpoint.location,
                        communityDateLabel: `Verified ${activeMap.lastVerifiedDate}`,
                        caption: selectedCheckpoint.description,
                        communityCaption: selectedCheckpoint.description,
                        featuredInCommunity: false,
                      })
                    }
                    className="group relative overflow-hidden rounded-md border border-outline-variant h-44 w-full cursor-pointer"
                  >
                    <img
                      src={selectedCheckpoint.photoUrl}
                      alt={`${selectedCheckpoint.name} scenery`}
                      className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                    />
                    <span className="absolute right-2.5 bottom-2.5 px-2.5 py-1 rounded bg-deep-charcoal/80 text-warm-cream font-body text-label-sm inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        zoom_in
                      </span>
                      View photo
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-md bg-surface-container-low p-3">
                    <span className="font-body text-label-lg text-on-surface block mb-1.5">
                      Documented Facilities
                    </span>
                    {selectedCheckpoint.facilities.length > 0 ? (
                      <ul className="space-y-1 text-body-sm text-on-surface-variant">
                        {selectedCheckpoint.facilities.map((fac) => (
                          <li key={fac} className="flex items-start gap-1.5">
                            <span
                              className="material-symbols-outlined text-primary text-sm mt-0.5 shrink-0"
                              aria-hidden="true"
                            >
                              check
                            </span>
                            <span>{fac}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        No independently verified permanent facilities. Confirm locally.
                      </p>
                    )}
                  </div>
                  <div className="rounded-md bg-surface-container-low p-3 flex flex-col gap-2">
                    <div>
                      <span className="font-body text-label-lg text-on-surface block mb-1">
                        Nearby Stay / Campsites
                      </span>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {selectedCheckpoint.accommodation ||
                          'No permanent overnight stay recorded at this waypoint.'}
                      </p>
                    </div>
                    {selectedCheckpoint.waterNote && (
                      <div className="pt-2 border-t border-outline-variant/60">
                        <span className="font-body text-label-sm font-semibold text-primary block">
                          Water Note
                        </span>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {selectedCheckpoint.waterNote}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            )}
          </div>
        )}

        {/* 7. ROUTE DIFFICULTY & SAFETY PANEL */}
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-headline-sm text-on-surface">
                Route Difficulty, Conditions &amp; Safety Advisory
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                {activeMap.difficultyRationale}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full border font-body text-label-lg ${diffStyle.bg} ${diffStyle.text} ${diffStyle.border}`}
              >
                {activeMap.difficulty}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md text-body-sm">
            {activeMap.majorAscents.length > 0 && (
              <div className="rounded-md bg-surface-container-low p-4">
                <h4 className="font-headline text-title-md text-on-surface mb-2">
                  Major Ascent Sections
                </h4>
                <ul className="space-y-1.5 text-on-surface-variant">
                  {activeMap.majorAscents.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
            {activeMap.difficultTerrain.length > 0 && (
              <div className="rounded-md bg-surface-container-low p-4">
                <h4 className="font-headline text-title-md text-on-surface mb-2">
                  Difficult Terrain
                </h4>
                <ul className="space-y-1.5 text-on-surface-variant">
                  {activeMap.difficultTerrain.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-md bg-surface-container-low p-4">
              <h4 className="font-headline text-title-md text-on-surface mb-2">
                Season &amp; Weather
              </h4>
              <p className="text-on-surface font-medium mb-1.5">{activeMap.seasonalAccessibility}</p>
              <ul className="space-y-1.5 text-on-surface-variant">
                {activeMap.weatherConsiderations.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
            {activeMap.safetyWarnings.length > 0 && (
              <div className="rounded-md bg-surface-container-low p-4 md:col-span-2">
                <h4 className="font-headline text-title-md text-on-surface mb-2 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-warning text-lg" aria-hidden="true">
                    health_and_safety
                  </span>
                  Important Safety Warnings
                </h4>
                <ul className="space-y-1.5 text-on-surface-variant">
                  {activeMap.safetyWarnings.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
            {activeMap.exitPoints.length > 0 && (
              <div className="rounded-md bg-surface-container-low p-4">
                <h4 className="font-headline text-title-md text-on-surface mb-2">
                  Documented Exit Points
                </h4>
                <ul className="space-y-1.5 text-on-surface-variant">
                  {activeMap.exitPoints.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="rounded-md bg-secondary-container/60 border border-outline-variant px-4 py-3 text-body-sm text-on-surface-variant">
            {ROUTE_SAFETY_DISCLAIMER}
            <span className="block mt-1 font-mono text-label-sm text-on-surface">
              Route ID: {activeMap.routeId} • Last verified: {activeMap.lastVerifiedDate}
            </span>
          </div>
        </div>

        {/* 8. COMMUNITY-BASED TRAIL UPDATES (MODERATED) */}
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Community Trail Updates
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-body text-label-sm">
                  User-Submitted • Moderated Separately
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Recent condition notes from registered trekkers. Community reports are reviewed by a
                moderator before appearing publicly and are kept distinct from official verified map
                data.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth('login');
                  return;
                }
                setShowReportForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                {showReportForm ? 'close' : 'add_comment'}
              </span>
              <span>
                {!currentUser
                  ? 'Sign In to Report Update'
                  : showReportForm
                    ? 'Cancel'
                    : 'Submit Trail Update'}
              </span>
            </button>
          </div>

          {reportNotice && (
            <div className="rounded-md bg-surface-container-low border border-outline-variant px-4 py-2.5 text-body-sm text-on-surface">
              {reportNotice}
            </div>
          )}

          {showReportForm && currentUser && (
            <form
              onSubmit={(e) => void handleSubmitReport(e)}
              className="rounded-md bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1 text-label-sm text-on-surface">
                  <span>Update Type</span>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as TrailReportType)}
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
                  >
                    {REPORT_TYPES.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-label-sm text-on-surface">
                  <span>Nearest Checkpoint</span>
                  <input
                    type="text"
                    value={reportCheckpoint}
                    maxLength={80}
                    onChange={(e) => setReportCheckpoint(e.target.value)}
                    placeholder="e.g. Kalipokhri"
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1 text-label-sm text-on-surface">
                  <span>Date Observed</span>
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1 text-label-sm text-on-surface">
                <span>Condition Observation</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  required
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder="Share factual observations: snowline, mud, bridge damage, temporary closure notice, weather, or lodge status."
                  className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-outline-variant bg-surface-container-lowest text-label-sm text-on-surface hover:border-primary cursor-pointer">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    add_a_photo
                  </span>
                  <span>{reportPhoto ? 'Change Photo' : 'Attach Trail Photo (optional)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleReportPhoto(e)}
                    className="sr-only"
                  />
                </label>
                <button
                  type="submit"
                  disabled={reportBusy}
                  className="px-5 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 font-body text-label-lg cursor-pointer"
                >
                  {reportBusy ? 'Submitting…' : 'Submit for Moderation'}
                </button>
              </div>
              {reportPhoto && (
                <div className="flex items-center gap-3">
                  <img
                    src={reportPhoto}
                    alt="Trail report attachment preview"
                    className="w-20 h-14 rounded object-cover border border-outline-variant"
                  />
                  <button
                    type="button"
                    onClick={() => setReportPhoto('')}
                    className="text-label-sm text-error hover:underline cursor-pointer"
                  >
                    Remove photo
                  </button>
                </div>
              )}
            </form>
          )}

          {reportsLoading ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              Loading community updates…
            </p>
          ) : reports.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              No moderator-approved community trail updates for {activeMap.name} yet. Walked this
              route recently? Share an update to help fellow trekkers.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {reports.map((rep) => {
                const typeMeta =
                  REPORT_TYPES.find((r) => r.id === rep.reportType) ?? REPORT_TYPES[0];
                return (
                  <article
                    key={rep.id}
                    className="rounded-md border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-body text-label-sm font-semibold text-on-surface">
                        <span
                          className="material-symbols-outlined text-base text-secondary"
                          aria-hidden="true"
                        >
                          {typeMeta.icon}
                        </span>
                        {typeMeta.label}
                        {rep.checkpointName ? ` • ${rep.checkpointName}` : ''}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-body font-medium ${
                          rep.status === 'approved'
                            ? 'bg-secondary-container text-on-secondary-container'
                            : rep.status === 'rejected'
                              ? 'bg-[#A62626]/15 text-error'
                              : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        {rep.status === 'approved'
                          ? 'Community Report'
                          : rep.status === 'rejected'
                            ? 'Not Published'
                            : 'Pending Review'}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface">{rep.summary}</p>
                    {rep.photoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPhoto({
                            id: rep.id,
                            image: rep.photoUrl!,
                            alt: `Trail report at ${rep.checkpointName || activeMap.name}`,
                            handle: rep.authorHandle,
                            locationLabel: rep.checkpointName || activeMap.name,
                            communityDateLabel: rep.observedDate,
                            caption: rep.summary,
                            communityCaption: rep.summary,
                            featuredInCommunity: false,
                          })
                        }
                        className="self-start overflow-hidden rounded border border-outline-variant cursor-pointer"
                      >
                        <img
                          src={rep.photoUrl}
                          alt={`Trail observation photo by ${rep.authorName}`}
                          className="w-36 h-24 object-cover"
                        />
                      </button>
                    )}
                    {rep.moderatorNote && (
                      <p className="font-body text-label-sm text-primary">
                        Moderator note: {rep.moderatorNote}
                      </p>
                    )}
                    <p className="font-body text-label-sm text-on-surface-variant">
                      Reported by {rep.authorName} ({rep.authorHandle}) • Observed{' '}
                      {rep.observedDate}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Map Modal */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeMap.name} fullscreen map`}
          className="fixed inset-0 z-[90] bg-deep-charcoal/85 backdrop-blur-xs p-3 sm:p-6 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-warm-cream">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-headline text-title-md">{activeMap.name}</span>
              <div className="flex flex-wrap items-center gap-1">
                {LAYERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectMapLayer(item.id)}
                    className={`px-2.5 py-1 rounded text-label-sm font-body cursor-pointer ${
                      layer === item.id
                        ? 'bg-primary text-on-primary'
                        : 'bg-white/10 text-warm-cream hover:bg-white/20'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white/15 hover:bg-white/25 text-warm-cream font-body text-label-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                close
              </span>
              Close (Esc)
            </button>
          </div>
          <div className="flex-1 min-h-0">{renderMapViewport(true)}</div>
        </div>
      )}
    </section>
  );
}
