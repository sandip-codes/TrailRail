import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  CommunityTrailReport,
  ReportModerationStatus,
  RouteDifficultyClass,
  SurroundingFeature,
  TrackPoint,
  TrailCheckpoint,
  TrailMapRecord,
  TrailReportType,
  TrailStatus,
  VerificationLevel,
} from '../data/trailMapsData';

export const MAP_ADMIN_EMAIL = 'connect.sandipbiswas@gmail.com';

export function isMapAdmin(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === MAP_ADMIN_EMAIL;
}

const VALID_STATES = new Set([
  'West Bengal',
  'Sikkim',
  'Himachal Pradesh',
  'Uttarakhand',
  'Other',
]);
const VALID_ROUTE_TYPES = new Set<TrailMapRecord['routeType']>([
  'Point-to-Point',
  'Out-and-Back',
  'Loop',
]);
const VALID_DIFFICULTIES = new Set<RouteDifficultyClass>([
  'Easy',
  'Moderate',
  'Difficult',
  'Very Difficult',
]);
const VALID_VERIFICATIONS = new Set<VerificationLevel>([
  'verified_gpx',
  'reference_waypoints',
  'unverified',
]);
const VALID_TRAIL_STATUSES = new Set<TrailStatus>([
  'advisory_required',
  'caution',
  'closed',
  'maintenance',
]);
const VALID_REPORT_TYPES = new Set<TrailReportType>([
  'condition',
  'closure',
  'damage',
  'weather',
  'checkpoint',
  'photo',
]);
const VALID_REPORT_STATUSES = new Set<ReportModerationStatus>([
  'pending',
  'approved',
  'rejected',
]);

function clamp(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function sanitizeImage(val: string | undefined | null, maxLen: number): string {
  const s = (val ?? '').trim();
  if (!s || s.length > maxLen) return '';
  if (
    s.startsWith('/assets/') ||
    s.startsWith('https://') ||
    s.startsWith('data:image/jpeg;base64,') ||
    s.startsWith('data:image/png;base64,') ||
    s.startsWith('data:image/webp;base64,')
  ) {
    return s;
  }
  return '';
}

function sanitizeHttpsUrl(val: string | undefined | null, maxLen = 2048): string {
  const s = (val ?? '').trim();
  if (!s || s.length > maxLen) return '';
  return s.startsWith('https://') ? s : '';
}

function sanitizeId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || `route-${Date.now()}`;
}

function toMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return 0;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function docToTrailMap(id: string, data: Record<string, unknown>): TrailMapRecord {
  const state = String(data.state ?? 'Other');
  const routeType = String(data.routeType ?? 'Out-and-Back');
  const difficulty = String(data.difficulty ?? 'Moderate');
  const verificationLevel = String(data.verificationLevel ?? 'unverified');
  const trailStatus = String(data.trailStatus ?? 'advisory_required');
  const details = safeJsonParse<{
    overview?: string;
    difficultyRationale?: string;
    distanceNote?: string;
    elevationSourceNote?: string;
    statusNote?: string;
    seasonalAccessibility?: string;
    majorAscents?: string[];
    difficultTerrain?: string[];
    weatherConsiderations?: string[];
    safetyWarnings?: string[];
    exitPoints?: string[];
    startingElevationM?: number;
    maxElevationM?: number;
    minElevationM?: number;
    estimatedGainM?: number;
    estimatedLossM?: number;
  }>(data.detailsJson, {});

  const checkpoints = safeJsonParse<TrailCheckpoint[]>(data.checkpointsJson, []);
  const trackPoints = safeJsonParse<TrackPoint[]>(data.trackPointsJson, []);
  const surroundingFeatures = safeJsonParse<SurroundingFeature[]>(data.featuresJson, []);
  const docDist =
    typeof data.documentedDistanceKm === 'number' && data.documentedDistanceKm >= 0
      ? data.documentedDistanceKm
      : null;

  return {
    routeId: id,
    destinationId: String(data.destinationId ?? id),
    name: String(data.name ?? 'Untitled Trail'),
    region: String(data.region ?? ''),
    state: (VALID_STATES.has(state) ? state : 'Other') as TrailMapRecord['state'],
    routeType: (VALID_ROUTE_TYPES.has(routeType as TrailMapRecord['routeType'])
      ? routeType
      : 'Out-and-Back') as TrailMapRecord['routeType'],
    difficulty: (VALID_DIFFICULTIES.has(difficulty as RouteDifficultyClass)
      ? difficulty
      : 'Moderate') as RouteDifficultyClass,
    typicalDuration: String(data.typicalDuration ?? ''),
    documentedDistanceKm: docDist,
    verificationLevel: (VALID_VERIFICATIONS.has(verificationLevel as VerificationLevel)
      ? verificationLevel
      : 'unverified') as VerificationLevel,
    trailStatus: (VALID_TRAIL_STATUSES.has(trailStatus as TrailStatus)
      ? trailStatus
      : 'advisory_required') as TrailStatus,
    published: Boolean(data.published),
    isCustomDestination: Boolean(data.isCustomDestination),
    dataSource: String(data.dataSource ?? 'Not specified'),
    lastVerifiedDate: String(data.lastVerifiedDate ?? ''),
    overview: details.overview ?? '',
    difficultyRationale: details.difficultyRationale ?? '',
    distanceNote: details.distanceNote ?? '',
    elevationSourceNote: details.elevationSourceNote ?? 'Elevation source not specified.',
    statusNote: details.statusNote ?? '',
    seasonalAccessibility: details.seasonalAccessibility ?? '',
    majorAscents: Array.isArray(details.majorAscents) ? details.majorAscents : [],
    difficultTerrain: Array.isArray(details.difficultTerrain) ? details.difficultTerrain : [],
    weatherConsiderations: Array.isArray(details.weatherConsiderations)
      ? details.weatherConsiderations
      : [],
    safetyWarnings: Array.isArray(details.safetyWarnings) ? details.safetyWarnings : [],
    exitPoints: Array.isArray(details.exitPoints) ? details.exitPoints : [],
    startingElevationM: details.startingElevationM,
    maxElevationM: details.maxElevationM,
    minElevationM: details.minElevationM,
    estimatedGainM: details.estimatedGainM,
    estimatedLossM: details.estimatedLossM,
    checkpoints: Array.isArray(checkpoints) ? checkpoints : [],
    trackPoints: Array.isArray(trackPoints) ? trackPoints : [],
    surroundingFeatures: Array.isArray(surroundingFeatures) ? surroundingFeatures : [],
    customIllustrationUrl:
      typeof data.customIllustrationUrl === 'string' && data.customIllustrationUrl
        ? data.customIllustrationUrl
        : undefined,
    customPdfGuideUrl:
      typeof data.customPdfGuideUrl === 'string' && data.customPdfGuideUrl
        ? data.customPdfGuideUrl
        : undefined,
  };
}

function docToTrailReport(id: string, data: Record<string, unknown>): CommunityTrailReport {
  const reportType = String(data.reportType ?? 'condition');
  const status = String(data.status ?? 'pending');
  const createdAtMs = toMs(data.createdAt);
  return {
    id,
    routeId: String(data.routeId ?? ''),
    destinationName: String(data.destinationName ?? ''),
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Explorer'),
    authorHandle: String(data.authorHandle ?? '@explorer'),
    reportType: (VALID_REPORT_TYPES.has(reportType as TrailReportType)
      ? reportType
      : 'condition') as TrailReportType,
    checkpointName: String(data.checkpointName ?? ''),
    observedDate: String(data.observedDate ?? ''),
    summary: String(data.summary ?? ''),
    photoUrl: typeof data.photoUrl === 'string' && data.photoUrl ? data.photoUrl : undefined,
    status: (VALID_REPORT_STATUSES.has(status as ReportModerationStatus)
      ? status
      : 'pending') as ReportModerationStatus,
    moderatorNote:
      typeof data.moderatorNote === 'string' && data.moderatorNote ? data.moderatorNote : undefined,
    createdAtMs,
    createdAtLabel: createdAtMs
      ? new Date(createdAtMs).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : String(data.observedDate ?? 'Recent'),
  };
}

export async function fetchPublishedTrailMaps(): Promise<TrailMapRecord[]> {
  const path = 'trailMaps';
  try {
    const q = query(collection(db, 'trailMaps'), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToTrailMap(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllTrailMapsForAdmin(): Promise<TrailMapRecord[]> {
  const path = 'trailMaps';
  try {
    const q = query(collection(db, 'trailMaps'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToTrailMap(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudTrailMap(
  record: TrailMapRecord,
  adminUid: string,
): Promise<TrailMapRecord> {
  const routeId = sanitizeId(record.routeId);
  const destinationId = sanitizeId(record.destinationId || routeId).slice(0, 40);
  const ref = doc(db, 'trailMaps', routeId);
  const path = `trailMaps/${routeId}`;

  const cleanCheckpoints = record.checkpoints.slice(0, 40).map((cp, idx) => ({
    ...cp,
    id: sanitizeId(cp.id || `cp-${idx + 1}`).slice(0, 48),
    name: clamp(cp.name, 80) || `Checkpoint ${idx + 1}`,
    location: clamp(cp.location, 100),
    description: clamp(cp.description, 360),
    accommodation: clamp(cp.accommodation, 180) || undefined,
    waterNote: clamp(cp.waterNote, 180) || undefined,
    photoUrl: sanitizeImage(cp.photoUrl, 120000) || undefined,
    facilities: (cp.facilities ?? []).slice(0, 10).map((f) => clamp(f, 80)).filter(Boolean),
  }));

  let trackPoints = record.trackPoints.slice(0, 350).map((pt) => ({
    lat: Number(pt.lat.toFixed(5)),
    lng: Number(pt.lng.toFixed(5)),
    ...(typeof pt.ele === 'number' && Number.isFinite(pt.ele) ? { ele: Math.round(pt.ele) } : {}),
  }));
  let trackPointsJson = JSON.stringify(trackPoints);
  while (trackPointsJson.length > 90000 && trackPoints.length > 20) {
    trackPoints = trackPoints.filter((_, i) => i % 2 === 0 || i === trackPoints.length - 1);
    trackPointsJson = JSON.stringify(trackPoints);
  }

  const checkpointsJson = JSON.stringify(cleanCheckpoints).slice(0, 180000);
  const featuresJson = JSON.stringify(record.surroundingFeatures.slice(0, 30)).slice(0, 20000);
  const detailsJson = JSON.stringify({
    overview: clamp(record.overview, 1000),
    difficultyRationale: clamp(record.difficultyRationale, 600),
    distanceNote: clamp(record.distanceNote, 400),
    elevationSourceNote: clamp(record.elevationSourceNote, 400),
    statusNote: clamp(record.statusNote, 400),
    seasonalAccessibility: clamp(record.seasonalAccessibility, 400),
    majorAscents: record.majorAscents.slice(0, 10).map((s) => clamp(s, 220)).filter(Boolean),
    difficultTerrain: record.difficultTerrain.slice(0, 10).map((s) => clamp(s, 220)).filter(Boolean),
    weatherConsiderations: record.weatherConsiderations
      .slice(0, 10)
      .map((s) => clamp(s, 220))
      .filter(Boolean),
    safetyWarnings: record.safetyWarnings.slice(0, 12).map((s) => clamp(s, 240)).filter(Boolean),
    exitPoints: record.exitPoints.slice(0, 8).map((s) => clamp(s, 240)).filter(Boolean),
    startingElevationM: record.startingElevationM,
    maxElevationM: record.maxElevationM,
    minElevationM: record.minElevationM,
    estimatedGainM: record.estimatedGainM,
    estimatedLossM: record.estimatedLossM,
  }).slice(0, 20000);

  const payload = {
    destinationId,
    name: clamp(record.name, 100) || 'Untitled Trail',
    region: clamp(record.region, 120),
    state: VALID_STATES.has(record.state) ? record.state : 'Other',
    routeType: VALID_ROUTE_TYPES.has(record.routeType) ? record.routeType : 'Out-and-Back',
    difficulty: VALID_DIFFICULTIES.has(record.difficulty) ? record.difficulty : 'Moderate',
    typicalDuration: clamp(record.typicalDuration, 80),
    documentedDistanceKm:
      typeof record.documentedDistanceKm === 'number' &&
      Number.isFinite(record.documentedDistanceKm) &&
      record.documentedDistanceKm >= 0
        ? Math.min(2000, Number(record.documentedDistanceKm.toFixed(1)))
        : -1,
    verificationLevel: VALID_VERIFICATIONS.has(record.verificationLevel)
      ? record.verificationLevel
      : 'unverified',
    trailStatus: VALID_TRAIL_STATUSES.has(record.trailStatus)
      ? record.trailStatus
      : 'advisory_required',
    published: Boolean(record.published),
    isCustomDestination: Boolean(record.isCustomDestination),
    dataSource: clamp(record.dataSource, 240) || 'Not specified',
    lastVerifiedDate: clamp(record.lastVerifiedDate, 20) || new Date().toISOString().slice(0, 10),
    detailsJson,
    checkpointsJson,
    trackPointsJson,
    featuresJson,
    customIllustrationUrl: sanitizeImage(record.customIllustrationUrl, 240000),
    customPdfGuideUrl: sanitizeHttpsUrl(record.customPdfGuideUrl, 2048),
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return {
      ...record,
      routeId,
      destinationId,
      checkpoints: cleanCheckpoints,
      trackPoints,
      customIllustrationUrl: payload.customIllustrationUrl || undefined,
      customPdfGuideUrl: payload.customPdfGuideUrl || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudTrailMap(routeId: string): Promise<void> {
  const id = sanitizeId(routeId);
  const path = `trailMaps/${id}`;
  try {
    await deleteDoc(doc(db, 'trailMaps', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTrailReportsForRoute(
  routeId: string,
  currentUid: string | null,
): Promise<CommunityTrailReport[]> {
  const path = 'trailReports';
  try {
    const approvedQ = query(
      collection(db, 'trailReports'),
      where('routeId', '==', routeId),
      where('status', '==', 'approved'),
      limit(40),
    );
    const snaps = [await getDocs(approvedQ)];

    if (currentUid) {
      const ownQ = query(
        collection(db, 'trailReports'),
        where('routeId', '==', routeId),
        where('authorId', '==', currentUid),
        limit(20),
      );
      snaps.push(await getDocs(ownQ));
    }

    const byId = new Map<string, CommunityTrailReport>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        byId.set(d.id, docToTrailReport(d.id, d.data()));
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllTrailReportsForAdmin(): Promise<CommunityTrailReport[]> {
  const path = 'trailReports';
  try {
    const q = query(collection(db, 'trailReports'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToTrailReport(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitCloudTrailReport(input: {
  routeId: string;
  destinationName: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  reportType: TrailReportType;
  checkpointName: string;
  observedDate: string;
  summary: string;
  photoUrl?: string;
}): Promise<CommunityTrailReport> {
  const id = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `trailReports/${id}`;
  const cleanHandle = input.authorHandle.startsWith('@')
    ? input.authorHandle.toLowerCase().replace(/[^a-z0-9_@]/g, '').slice(0, 40)
    : '@explorer';
  const payload = {
    routeId: sanitizeId(input.routeId),
    destinationName: clamp(input.destinationName, 100) || 'Trail',
    authorId: input.authorId,
    authorName: clamp(input.authorName, 60) || 'Explorer',
    authorHandle: cleanHandle.length >= 2 ? cleanHandle : '@explorer',
    reportType: VALID_REPORT_TYPES.has(input.reportType) ? input.reportType : 'condition',
    checkpointName: clamp(input.checkpointName, 80),
    observedDate: clamp(input.observedDate, 20) || new Date().toISOString().slice(0, 10),
    summary: clamp(input.summary, 600),
    photoUrl: sanitizeImage(input.photoUrl, 225000),
    status: 'pending' as const,
    moderatorNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'trailReports', id), payload);
    return {
      id,
      routeId: payload.routeId,
      destinationName: payload.destinationName,
      authorId: payload.authorId,
      authorName: payload.authorName,
      authorHandle: payload.authorHandle,
      reportType: payload.reportType,
      checkpointName: payload.checkpointName,
      observedDate: payload.observedDate,
      summary: payload.summary,
      photoUrl: payload.photoUrl || undefined,
      status: 'pending',
      createdAtMs: Date.now(),
      createdAtLabel: 'Just now',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moderateCloudTrailReport(
  reportId: string,
  status: 'approved' | 'rejected',
  moderatorNote: string,
): Promise<void> {
  const id = sanitizeId(reportId);
  const path = `trailReports/${id}`;
  try {
    await updateDoc(doc(db, 'trailReports', id), {
      status,
      moderatorNote: clamp(moderatorNote, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudTrailReport(reportId: string): Promise<void> {
  const id = sanitizeId(reportId);
  const path = `trailReports/${id}`;
  try {
    await deleteDoc(doc(db, 'trailReports', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
