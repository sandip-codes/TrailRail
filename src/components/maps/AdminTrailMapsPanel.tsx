import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_TRAIL_MAPS,
  computeRouteStats,
  getTrailStatusMeta,
  getVerificationMeta,
  type CheckpointKind,
  type CommunityTrailReport,
  type ReportModerationStatus,
  type RouteDifficultyClass,
  type TrailCheckpoint,
  type TrailMapRecord,
  type TrailStatus,
  type VerificationLevel,
} from '../../data/trailMapsData';
import {
  deleteCloudTrailMap,
  deleteCloudTrailReport,
  fetchAllTrailMapsForAdmin,
  fetchAllTrailReportsForAdmin,
  moderateCloudTrailReport,
  saveCloudTrailMap,
} from '../../services/trailMapsService';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import { parseGpxXml } from '../../utils/trailMapExports';
import { ALL_CHECKPOINT_KINDS, CHECKPOINT_KIND_META } from './checkpointMeta';

interface AdminTrailMapsPanelProps {
  adminUid: string;
  cloudOverrides: Record<string, TrailMapRecord>;
  onMapsChanged: (updatedAll: TrailMapRecord[]) => void;
  onPreviewRoute: (destinationId: string) => void;
}

function linesToArray(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function createBlankRoute(): TrailMapRecord {
  const id = `custom-trek-${Date.now().toString(36)}`;
  return {
    routeId: id,
    destinationId: id,
    name: 'New Himalayan Trek',
    region: '',
    state: 'Himachal Pradesh',
    overview: '',
    routeType: 'Out-and-Back',
    difficulty: 'Moderate',
    difficultyRationale: '',
    typicalDuration: '3–4 Days',
    documentedDistanceKm: null,
    distanceNote: 'Distance pending verification.',
    elevationSourceNote: 'Elevation data pending verification.',
    verificationLevel: 'unverified',
    trailStatus: 'advisory_required',
    statusNote: '',
    published: false,
    isCustomDestination: true,
    dataSource: 'Pending verification',
    lastVerifiedDate: new Date().toISOString().slice(0, 10),
    seasonalAccessibility: '',
    majorAscents: [],
    difficultTerrain: [],
    weatherConsiderations: [],
    safetyWarnings: [],
    exitPoints: [],
    checkpoints: [],
    trackPoints: [],
    surroundingFeatures: [],
  };
}

export function AdminTrailMapsPanel({
  adminUid,
  cloudOverrides,
  onMapsChanged,
  onPreviewRoute,
}: AdminTrailMapsPanelProps) {
  const [subTab, setSubTab] = useState<'routes' | 'moderation'>('routes');
  const [adminMaps, setAdminMaps] = useState<TrailMapRecord[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    DEFAULT_TRAIL_MAPS.sandakphu.routeId,
  );
  const [draft, setDraft] = useState<TrailMapRecord>(() => ({
    ...DEFAULT_TRAIL_MAPS.sandakphu,
  }));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [importWptsOnGpx, setImportWptsOnGpx] = useState(true);
  const [expandedCpId, setExpandedCpId] = useState<string | null>(null);

  // Moderation state
  const [reports, setReports] = useState<CommunityTrailReport[]>([]);
  const [reportFilter, setReportFilter] = useState<'all' | ReportModerationStatus>('pending');
  const [reportsLoading, setReportsLoading] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    void fetchAllTrailMapsForAdmin()
      .then((rows) => {
        setAdminMaps(rows);
        onMapsChanged(rows);
      })
      .catch(() => {
        setAdminMaps(Object.values(cloudOverrides));
      });
  }, []);

  useEffect(() => {
    if (subTab !== 'moderation') return;
    setReportsLoading(true);
    void fetchAllTrailReportsForAdmin()
      .then((rows) => setReports(rows))
      .catch(() => setStatusMsg('Could not load community trail reports.'))
      .finally(() => setReportsLoading(false));
  }, [subTab]);

  const mergedRoutes = useMemo(() => {
    const byDest = new Map<string, TrailMapRecord>();
    for (const base of Object.values(DEFAULT_TRAIL_MAPS)) {
      byDest.set(base.destinationId, base);
    }
    for (const override of adminMaps) {
      byDest.set(override.destinationId, override);
    }
    return Array.from(byDest.values());
  }, [adminMaps]);

  const cloudRouteIds = useMemo(() => new Set(adminMaps.map((m) => m.routeId)), [adminMaps]);

  const selectRoute = (record: TrailMapRecord) => {
    setSelectedRouteId(record.routeId);
    setDraft(JSON.parse(JSON.stringify(record)) as TrailMapRecord);
    setExpandedCpId(null);
    setStatusMsg(null);
  };

  const handleCreateNew = () => {
    const fresh = createBlankRoute();
    setSelectedRouteId(fresh.routeId);
    setDraft(fresh);
    setExpandedCpId(null);
    setStatusMsg('Drafted a new trekking route. Add details, GPX or checkpoints, then click Save.');
  };

  const handleUploadGpx = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseGpxXml(text);
      setDraft((prev) => {
        const next: TrailMapRecord = {
          ...prev,
          trackPoints: parsed.trackPoints.length >= 2 ? parsed.trackPoints : prev.trackPoints,
          checkpoints:
            importWptsOnGpx && parsed.waypoints.length > 0 ? parsed.waypoints : prev.checkpoints,
          verificationLevel:
            parsed.trackPoints.length >= 2 ? 'verified_gpx' : prev.verificationLevel,
          lastVerifiedDate: new Date().toISOString().slice(0, 10),
          dataSource: `Uploaded GPX (${file.name}) & OpenStreetMap contributors`,
        };
        const stats = computeRouteStats(next);
        if (stats.totalDistanceKm !== null) {
          next.documentedDistanceKm = stats.totalDistanceKm;
          next.distanceNote = `Calculated from uploaded GPX file (${file.name}).`;
        }
        return next;
      });
      setStatusMsg(
        `Parsed ${parsed.trackPoints.length} track points and ${parsed.waypoints.length} waypoints from ${file.name}. Click Save Map to publish.`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to parse GPX file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleUploadIllustration = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 1400, 0.78, 230000);
      setDraft((prev) => ({ ...prev, customIllustrationUrl: dataUrl }));
      setStatusMsg('Uploaded custom illustrated trail map image. Click Save Map to persist.');
    } catch {
      setStatusMsg('Could not compress that illustration image. Try a JPEG or PNG under 5 MB.');
    } finally {
      e.target.value = '';
    }
  };

  const handleUploadCheckpointPhoto = async (cpId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 800, 0.74, 110000);
      setDraft((prev) => ({
        ...prev,
        checkpoints: prev.checkpoints.map((c) => (c.id === cpId ? { ...c, photoUrl: dataUrl } : c)),
      }));
    } catch {
      setStatusMsg('Could not process checkpoint photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddCheckpoint = () => {
    const last = draft.checkpoints[draft.checkpoints.length - 1];
    const newCp: TrailCheckpoint = {
      id: `cp-${Date.now().toString(36)}`,
      name: `Checkpoint ${draft.checkpoints.length + 1}`,
      kind: draft.checkpoints.length === 0 ? 'start' : 'landmark',
      location: draft.region || draft.state,
      lat: last ? Number((last.lat + 0.01).toFixed(5)) : 27.0,
      lng: last ? Number((last.lng + 0.01).toFixed(5)) : 88.0,
      gpsVerified: false,
      elevationM: last?.elevationM,
      distanceFromPrevKm: draft.checkpoints.length === 0 ? 0 : 2,
      durationFromPrev: '',
      description: '',
      facilities: [],
    };
    setDraft((prev) => ({ ...prev, checkpoints: [...prev.checkpoints, newCp] }));
    setExpandedCpId(newCp.id);
  };

  const moveCheckpoint = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.checkpoints.length) return;
    setDraft((prev) => {
      const list = [...prev.checkpoints];
      const [item] = list.splice(idx, 1);
      list.splice(target, 0, item);
      return { ...prev, checkpoints: list };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const saved = await saveCloudTrailMap(draft, adminUid);
      const nextList = [
        ...adminMaps.filter((m) => m.routeId !== saved.routeId),
        saved,
      ];
      setAdminMaps(nextList);
      onMapsChanged(nextList);
      setSelectedRouteId(saved.routeId);
      setDraft(saved);
      setStatusMsg(`Saved “${saved.name}” to Cloud Firestore.`);
    } catch {
      setStatusMsg('Failed to save map changes. Verify your connection and admin permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrReset = async () => {
    if (!cloudRouteIds.has(draft.routeId)) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await deleteCloudTrailMap(draft.routeId);
      const nextList = adminMaps.filter((m) => m.routeId !== draft.routeId);
      setAdminMaps(nextList);
      onMapsChanged(nextList);
      const fallback =
        DEFAULT_TRAIL_MAPS[draft.destinationId] ?? DEFAULT_TRAIL_MAPS.sandakphu;
      selectRoute(fallback);
      setStatusMsg(
        DEFAULT_TRAIL_MAPS[draft.destinationId]
          ? 'Reset route to built-in default data.'
          : 'Deleted custom trekking route.',
      );
    } catch {
      setStatusMsg('Could not delete route from Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const handleModerate = async (reportId: string, status: 'approved' | 'rejected') => {
    try {
      const note = noteDrafts[reportId] ?? '';
      await moderateCloudTrailReport(reportId, status, note);
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId ? { ...r, status, moderatorNote: note || undefined } : r,
        ),
      );
    } catch {
      setStatusMsg('Could not update report moderation status.');
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      await deleteCloudTrailReport(reportId);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch {
      setStatusMsg('Could not delete report.');
    }
  };

  const filteredReports = useMemo(
    () =>
      reportFilter === 'all' ? reports : reports.filter((r) => r.status === reportFilter),
    [reports, reportFilter],
  );
  const pendingCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports],
  );

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header & Sub-tab switcher */}
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            Admin Trail Map Manager
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Manage official routes, upload verified GPX tracks or illustrated maps, edit checkpoints
            and verification dates, and moderate community trail updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('routes')}
            className={`px-3.5 py-2 rounded-md font-body text-label-sm cursor-pointer ${
              subTab === 'routes'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            Routes &amp; Maps ({mergedRoutes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('moderation')}
            className={`px-3.5 py-2 rounded-md font-body text-label-sm cursor-pointer ${
              subTab === 'moderation'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            Community Updates{pendingCount > 0 ? ` (${pendingCount} pending)` : ''}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-md border border-outline-variant bg-secondary-container text-on-secondary-container px-4 py-2.5 text-body-sm flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-label-sm font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {subTab === 'routes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Route sidebar */}
          <aside className="lg:col-span-4 rounded-lg bg-surface-container-lowest border border-outline-variant p-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleCreateNew}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                add_location_alt
              </span>
              Add New Trekking Route
            </button>
            <ul className="flex flex-col gap-1.5 max-h-[640px] overflow-y-auto">
              {mergedRoutes.map((route) => {
                const active = route.routeId === selectedRouteId;
                const status = getTrailStatusMeta(route.trailStatus);
                return (
                  <li key={route.routeId}>
                    <button
                      type="button"
                      onClick={() => selectRoute(route)}
                      className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-secondary-container/70 border-primary'
                          : 'bg-surface-container-low/60 border-transparent hover:border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-label-lg text-on-surface truncate">
                          {route.name}
                        </span>
                        {!route.published && (
                          <span className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-body text-on-surface-variant">
                            Draft
                          </span>
                        )}
                      </div>
                      <p className="font-body text-label-sm text-on-surface-variant truncate">
                        {route.state} • {route.checkpoints.length} pts •{' '}
                        {getVerificationMeta(route.verificationLevel).shortLabel}
                      </p>
                      {route.trailStatus !== 'advisory_required' && (
                        <span className="inline-block mt-1 text-[11px] text-error font-medium">
                          {status.label}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Route editor */}
          <div className="lg:col-span-8 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">{draft.name}</h3>
                <p className="font-mono text-label-sm text-on-surface-variant">
                  ID: {draft.routeId}
                  {cloudRouteIds.has(draft.routeId) ? ' • Cloud override active' : ' • Built-in default'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-outline-variant bg-surface-container-low text-label-sm text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.published}
                    onChange={(e) => setDraft((p) => ({ ...p, published: e.target.checked }))}
                  />
                  <span>Published</span>
                </label>
                <button
                  type="button"
                  onClick={() => onPreviewRoute(draft.destinationId)}
                  className="px-3 py-1.5 rounded-md border border-outline-variant bg-surface-container-low text-on-surface text-label-sm hover:border-primary cursor-pointer"
                >
                  Open Map
                </button>
              </div>
            </div>

            {/* Core metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-label-sm">
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Trek Name</span>
                <input
                  type="text"
                  value={draft.name}
                  maxLength={100}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Region / National Park</span>
                <input
                  type="text"
                  value={draft.region}
                  maxLength={120}
                  onChange={(e) => setDraft((p) => ({ ...p, region: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>State</span>
                <select
                  value={draft.state}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, state: e.target.value as TrailMapRecord['state'] }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                >
                  {['West Bengal', 'Sikkim', 'Himachal Pradesh', 'Uttarakhand', 'Other'].map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Route Type</span>
                <select
                  value={draft.routeType}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      routeType: e.target.value as TrailMapRecord['routeType'],
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                >
                  <option value="Out-and-Back">Out-and-Back</option>
                  <option value="Point-to-Point">Point-to-Point</option>
                  <option value="Loop">Loop</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Difficulty Classification</span>
                <select
                  value={draft.difficulty}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      difficulty: e.target.value as RouteDifficultyClass,
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                >
                  {(['Easy', 'Moderate', 'Difficult', 'Very Difficult'] as const).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Typical Duration</span>
                <input
                  type="text"
                  value={draft.typicalDuration}
                  maxLength={80}
                  onChange={(e) => setDraft((p) => ({ ...p, typicalDuration: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Documented Distance (km)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={draft.documentedDistanceKm ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      documentedDistanceKm:
                        e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Last Verification Date</span>
                <input
                  type="date"
                  value={draft.lastVerifiedDate}
                  onChange={(e) => setDraft((p) => ({ ...p, lastVerifiedDate: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Verification Level</span>
                <select
                  value={draft.verificationLevel}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      verificationLevel: e.target.value as VerificationLevel,
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                >
                  <option value="verified_gpx">Verified GPX Route Track</option>
                  <option value="reference_waypoints">Reference Waypoint Corridor</option>
                  <option value="unverified">Navigation Data Not Yet Verified</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-on-surface">
                <span>Route Status</span>
                <select
                  value={draft.trailStatus}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, trailStatus: e.target.value as TrailStatus }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                >
                  <option value="advisory_required">Seasonal — Check Local Advisory</option>
                  <option value="caution">Caution Advised</option>
                  <option value="closed">Temporarily Closed</option>
                  <option value="maintenance">Under Maintenance</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-on-surface sm:col-span-2">
                <span>Status / Closure Advisory Note</span>
                <input
                  type="text"
                  value={draft.statusNote ?? ''}
                  maxLength={400}
                  onChange={(e) => setDraft((p) => ({ ...p, statusNote: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface sm:col-span-2">
                <span>Data Source &amp; Attribution</span>
                <input
                  type="text"
                  value={draft.dataSource}
                  maxLength={240}
                  onChange={(e) => setDraft((p) => ({ ...p, dataSource: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface sm:col-span-2">
                <span>Route Overview</span>
                <textarea
                  rows={2}
                  value={draft.overview}
                  maxLength={1000}
                  onChange={(e) => setDraft((p) => ({ ...p, overview: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-on-surface sm:col-span-2">
                <span>External Official PDF Guide URL (optional HTTPS)</span>
                <input
                  type="url"
                  value={draft.customPdfGuideUrl ?? ''}
                  placeholder="https://..."
                  onChange={(e) => setDraft((p) => ({ ...p, customPdfGuideUrl: e.target.value }))}
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
            </div>

            {/* GPX & Custom Illustrated Map Uploads */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2">
                <span className="font-body text-label-lg text-on-surface">
                  GPX Route File ({draft.trackPoints.length} track pts)
                </span>
                <label className="inline-flex items-center gap-1.5 text-label-sm text-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importWptsOnGpx}
                    onChange={(e) => setImportWptsOnGpx(e.target.checked)}
                  />
                  Replace checkpoints if GPX contains waypoints
                </label>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="px-3 py-1.5 rounded bg-primary text-on-primary text-label-sm font-body cursor-pointer hover:bg-primary-container">
                    Upload .GPX File
                    <input
                      type="file"
                      accept=".gpx,application/gpx+xml,application/xml,text/xml"
                      onChange={(e) => void handleUploadGpx(e)}
                      className="sr-only"
                    />
                  </label>
                  {draft.trackPoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          trackPoints: [],
                          verificationLevel:
                            p.checkpoints.length >= 2 ? 'reference_waypoints' : 'unverified',
                        }))
                      }
                      className="text-label-sm text-error hover:underline cursor-pointer"
                    >
                      Clear Track
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-md border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2">
                <span className="font-body text-label-lg text-on-surface">
                  Custom Illustrated Map (optional)
                </span>
                <p className="font-body text-label-sm text-on-surface-variant">
                  Leave empty to use TrailRail’s automatic vector topographic map.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="px-3 py-1.5 rounded bg-secondary text-on-secondary text-label-sm font-body cursor-pointer hover:opacity-90">
                    {draft.customIllustrationUrl ? 'Replace Image' : 'Upload PNG / JPG'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadIllustration(e)}
                      className="sr-only"
                    />
                  </label>
                  {draft.customIllustrationUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, customIllustrationUrl: undefined }))}
                      className="text-label-sm text-error hover:underline cursor-pointer"
                    >
                      Revert to Vector
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Checkpoints Editor */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h4 className="font-headline text-title-md text-on-surface">
                  Checkpoints ({draft.checkpoints.length})
                </h4>
                <button
                  type="button"
                  onClick={handleAddCheckpoint}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-outline-variant bg-surface-container-low text-label-sm text-on-surface hover:border-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    add
                  </span>
                  Add Checkpoint
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {draft.checkpoints.map((cp, idx) => {
                  const open = expandedCpId === cp.id;
                  return (
                    <div
                      key={cp.id}
                      className="rounded-md border border-outline-variant bg-surface-container-low"
                    >
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedCpId(open ? null : cp.id)}
                          className="flex-1 text-left font-body text-body-sm font-medium text-on-surface truncate cursor-pointer"
                        >
                          {idx + 1}. {cp.name} ({CHECKPOINT_KIND_META[cp.kind].shortLabel}
                          {typeof cp.elevationM === 'number' ? `, ${cp.elevationM} m` : ''})
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveCheckpoint(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move checkpoint up"
                            className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base">arrow_upward</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCheckpoint(idx, 1)}
                            disabled={idx === draft.checkpoints.length - 1}
                            aria-label="Move checkpoint down"
                            className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base">
                              arrow_downward
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                checkpoints: p.checkpoints.filter((c) => c.id !== cp.id),
                              }))
                            }
                            aria-label="Delete checkpoint"
                            className="p-1 text-on-surface-variant hover:text-error cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base">delete</span>
                          </button>
                        </div>
                      </div>
                      {open && (
                        <div className="p-3 border-t border-outline-variant bg-surface-container-lowest grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-label-sm">
                          <label className="flex flex-col gap-1">
                            <span>Name</span>
                            <input
                              type="text"
                              value={cp.name}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id ? { ...c, name: e.target.value } : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Marker Type</span>
                            <select
                              value={cp.kind}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id
                                      ? { ...c, kind: e.target.value as CheckpointKind }
                                      : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            >
                              {ALL_CHECKPOINT_KINDS.map((k) => (
                                <option key={k} value={k}>
                                  {CHECKPOINT_KIND_META[k].label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Location</span>
                            <input
                              type="text"
                              value={cp.location}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id ? { ...c, location: e.target.value } : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Latitude (°N)</span>
                            <input
                              type="number"
                              step="0.00001"
                              value={cp.lat}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id ? { ...c, lat: Number(e.target.value) } : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm font-mono"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Longitude (°E)</span>
                            <input
                              type="number"
                              step="0.00001"
                              value={cp.lng}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id ? { ...c, lng: Number(e.target.value) } : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm font-mono"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Elevation (m)</span>
                            <input
                              type="number"
                              value={cp.elevationM ?? ''}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id
                                      ? {
                                          ...c,
                                          elevationM:
                                            e.target.value === ''
                                              ? undefined
                                              : Math.round(Number(e.target.value)),
                                        }
                                      : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm font-mono"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Leg Distance (km)</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={cp.distanceFromPrevKm ?? ''}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id
                                      ? {
                                          ...c,
                                          distanceFromPrevKm:
                                            e.target.value === ''
                                              ? undefined
                                              : Number(e.target.value),
                                        }
                                      : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm font-mono"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Walking Duration</span>
                            <input
                              type="text"
                              value={cp.durationFromPrev ?? ''}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id
                                      ? { ...c, durationFromPrev: e.target.value }
                                      : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            />
                          </label>
                          <label className="flex items-center gap-2 pt-5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cp.gpsVerified}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id ? { ...c, gpsVerified: e.target.checked } : c,
                                  ),
                                }))
                              }
                            />
                            <span>GPS Verified</span>
                          </label>
                          <label className="flex flex-col gap-1 sm:col-span-3">
                            <span>Description</span>
                            <textarea
                              rows={2}
                              value={cp.description}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id ? { ...c, description: e.target.value } : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            />
                          </label>
                          <label className="flex flex-col gap-1 sm:col-span-2">
                            <span>Facilities (comma-separated)</span>
                            <input
                              type="text"
                              value={cp.facilities.join(', ')}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id
                                      ? {
                                          ...c,
                                          facilities: e.target.value
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter(Boolean),
                                        }
                                      : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Stay / Campsite</span>
                            <input
                              type="text"
                              value={cp.accommodation ?? ''}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  checkpoints: p.checkpoints.map((c) =>
                                    c.id === cp.id
                                      ? { ...c, accommodation: e.target.value || undefined }
                                      : c,
                                  ),
                                }))
                              }
                              className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-body-sm"
                            />
                          </label>
                          <div className="sm:col-span-3 flex items-center gap-3">
                            <label className="px-2.5 py-1 rounded border border-outline-variant bg-surface-container-low cursor-pointer hover:border-primary">
                              {cp.photoUrl ? 'Change Photo' : 'Upload Photo'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleUploadCheckpointPhoto(cp.id, e)}
                                className="sr-only"
                              />
                            </label>
                            {cp.photoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    checkpoints: p.checkpoints.map((c) =>
                                      c.id === cp.id ? { ...c, photoUrl: undefined } : c,
                                    ),
                                  }))
                                }
                                className="text-error hover:underline cursor-pointer"
                              >
                                Remove Photo
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Safety & seasonal notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-label-sm">
              <label className="flex flex-col gap-1">
                <span>Safety Warnings (one per line)</span>
                <textarea
                  rows={3}
                  value={draft.safetyWarnings.join('\n')}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, safetyWarnings: linesToArray(e.target.value) }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Documented Exit Points (one per line)</span>
                <textarea
                  rows={3}
                  value={draft.exitPoints.join('\n')}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, exitPoints: linesToArray(e.target.value) }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-sm"
                />
              </label>
            </div>

            {/* Save / Delete actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant">
              {cloudRouteIds.has(draft.routeId) ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDeleteOrReset()}
                  className="px-4 py-2 rounded-md border border-error/40 text-error hover:bg-[#A62626]/10 font-body text-label-sm cursor-pointer"
                >
                  {DEFAULT_TRAIL_MAPS[draft.destinationId]
                    ? 'Reset to Default Route'
                    : 'Delete Custom Route'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="px-6 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 font-body text-label-lg cursor-pointer"
              >
                {saving ? 'Saving to Cloud…' : 'Save Trail Map'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setReportFilter(status)}
                className={`px-3 py-1.5 rounded-md font-body text-label-sm capitalize cursor-pointer ${
                  reportFilter === status
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          {reportsLoading ? (
            <p className="font-body text-body-sm text-on-surface-variant">Loading reports…</p>
          ) : filteredReports.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              No {reportFilter === 'all' ? '' : reportFilter} community trail reports right now.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredReports.map((rep) => (
                <article
                  key={rep.id}
                  className="rounded-md border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-headline text-title-md text-on-surface">
                        {rep.destinationName}
                      </span>
                      <span className="font-body text-label-sm text-on-surface-variant ml-2">
                        {rep.reportType} {rep.checkpointName ? `• ${rep.checkpointName}` : ''} •
                        Observed {rep.observedDate}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-label-sm font-body capitalize text-on-surface">
                      {rep.status}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface">{rep.summary}</p>
                  {rep.photoUrl && (
                    <img
                      src={rep.photoUrl}
                      alt="Reported trail condition"
                      className="w-40 h-24 rounded object-cover border border-outline-variant"
                    />
                  )}
                  <p className="font-body text-label-sm text-on-surface-variant">
                    Submitted by {rep.authorName} ({rep.authorHandle})
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Optional moderator note…"
                      maxLength={240}
                      value={noteDrafts[rep.id] ?? rep.moderatorNote ?? ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      className="flex-1 min-w-[200px] rounded border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-body-sm"
                    />
                    <button
                      type="button"
                      onClick={() => void handleModerate(rep.id, 'approved')}
                      className="px-3 py-1.5 rounded bg-primary text-on-primary text-label-sm cursor-pointer hover:bg-primary-container"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleModerate(rep.id, 'rejected')}
                      className="px-3 py-1.5 rounded bg-secondary text-on-secondary text-label-sm cursor-pointer hover:opacity-90"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteReport(rep.id)}
                      className="px-3 py-1.5 rounded border border-error/40 text-error text-label-sm cursor-pointer hover:bg-[#A62626]/10"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
