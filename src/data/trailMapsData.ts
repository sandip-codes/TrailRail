import type { Destination } from './trailData.ts';
import { IMAGES } from './trailData.ts';

export type CheckpointKind =
  | 'start'
  | 'destination'
  | 'campsite'
  | 'village'
  | 'viewpoint'
  | 'water'
  | 'landmark'
  | 'emergency';

export type RouteDifficultyClass = 'Easy' | 'Moderate' | 'Difficult' | 'Very Difficult';

export type TrailStatus = 'advisory_required' | 'caution' | 'closed' | 'maintenance';

export type VerificationLevel = 'verified_gpx' | 'reference_waypoints' | 'unverified';

export type MapLayerId = 'terrain' | 'satellite' | 'standard' | 'hybrid' | 'illustrated';

export type TrailReportType =
  | 'condition'
  | 'closure'
  | 'damage'
  | 'weather'
  | 'checkpoint'
  | 'photo';

export type ReportModerationStatus = 'pending' | 'approved' | 'rejected';

export interface TrackPoint {
  lat: number;
  lng: number;
  ele?: number;
}

export interface TrailCheckpoint {
  id: string;
  name: string;
  kind: CheckpointKind;
  location: string;
  lat: number;
  lng: number;
  gpsVerified: boolean;
  elevationM?: number;
  distanceFromPrevKm?: number;
  durationFromPrev?: string;
  description: string;
  facilities: string[];
  accommodation?: string;
  photoUrl?: string;
  waterNote?: string;
}

export interface SurroundingFeature {
  name: string;
  kind: 'peak' | 'river' | 'valley' | 'lake' | 'ridge';
  lat: number;
  lng: number;
  elevationM?: number;
  /** Optional polyline path for rivers/ridges */
  path?: Array<[number, number]>;
}

export interface TrailMapRecord {
  routeId: string;
  destinationId: string;
  name: string;
  region: string;
  state: Destination['state'] | 'Other';
  overview: string;
  routeType: 'Point-to-Point' | 'Out-and-Back' | 'Loop';
  difficulty: RouteDifficultyClass;
  difficultyRationale: string;
  typicalDuration: string;
  documentedDistanceKm: number | null;
  distanceNote: string;
  startingElevationM?: number;
  maxElevationM?: number;
  minElevationM?: number;
  estimatedGainM?: number;
  estimatedLossM?: number;
  elevationSourceNote: string;
  verificationLevel: VerificationLevel;
  trailStatus: TrailStatus;
  statusNote?: string;
  published: boolean;
  isCustomDestination?: boolean;
  dataSource: string;
  lastVerifiedDate: string;
  seasonalAccessibility: string;
  majorAscents: string[];
  difficultTerrain: string[];
  weatherConsiderations: string[];
  safetyWarnings: string[];
  exitPoints: string[];
  checkpoints: TrailCheckpoint[];
  /** Optional dense track points from an admin-uploaded GPX file */
  trackPoints: TrackPoint[];
  surroundingFeatures: SurroundingFeature[];
  customIllustrationUrl?: string;
  customPdfGuideUrl?: string;
  updatedAt?: string;
}

export interface CommunityTrailReport {
  id: string;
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
  status: ReportModerationStatus;
  moderatorNote?: string;
  createdAtLabel: string;
  createdAtMs: number;
}

export interface ElevationSample {
  distanceKm: number;
  elevationM: number;
  lat: number;
  lng: number;
  checkpointId?: string;
  checkpointName?: string;
}

export interface ComputedRouteStats {
  hasCoordinates: boolean;
  hasElevation: boolean;
  isApproximateElevation: boolean;
  isApproximateDistance: boolean;
  totalDistanceKm: number | null;
  startElevationM: number | null;
  maxElevationM: number | null;
  minElevationM: number | null;
  totalGainM: number | null;
  totalLossM: number | null;
  checkpointCumulativeKm: Record<string, number>;
  samples: ElevationSample[];
  legChanges: Array<{
    fromId: string;
    toId: string;
    fromName: string;
    toName: string;
    distanceKm: number | null;
    duration?: string;
    deltaM: number | null;
  }>;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getActivePolylinePoints(map: TrailMapRecord): TrackPoint[] {
  if (map.trackPoints.length >= 2) {
    return map.trackPoints;
  }
  return map.checkpoints
    .filter((cp) => Number.isFinite(cp.lat) && Number.isFinite(cp.lng))
    .map((cp) => ({
      lat: cp.lat,
      lng: cp.lng,
      ele: cp.elevationM,
    }));
}

export function computeRouteStats(map: TrailMapRecord): ComputedRouteStats {
  const validCheckpoints = map.checkpoints.filter(
    (cp) => Number.isFinite(cp.lat) && Number.isFinite(cp.lng),
  );
  const hasCoordinates = map.trackPoints.length >= 2 || validCheckpoints.length >= 2;
  const checkpointCumulativeKm: Record<string, number> = {};

  let runningKm = 0;
  validCheckpoints.forEach((cp, idx) => {
    if (idx === 0) {
      checkpointCumulativeKm[cp.id] = 0;
      return;
    }
    const prev = validCheckpoints[idx - 1];
    const leg =
      typeof cp.distanceFromPrevKm === 'number' && cp.distanceFromPrevKm >= 0
        ? cp.distanceFromPrevKm
        : Number((haversineKm(prev.lat, prev.lng, cp.lat, cp.lng) * 1.25).toFixed(1));
    runningKm = Number((runningKm + leg).toFixed(2));
    checkpointCumulativeKm[cp.id] = runningKm;
  });

  const legChanges = validCheckpoints.slice(1).map((cp, idx) => {
    const prev = validCheckpoints[idx];
    const deltaM =
      typeof cp.elevationM === 'number' && typeof prev.elevationM === 'number'
        ? Math.round(cp.elevationM - prev.elevationM)
        : null;
    const distanceKm =
      typeof cp.distanceFromPrevKm === 'number'
        ? cp.distanceFromPrevKm
        : Number((checkpointCumulativeKm[cp.id] - checkpointCumulativeKm[prev.id]).toFixed(1));
    return {
      fromId: prev.id,
      toId: cp.id,
      fromName: prev.name,
      toName: cp.name,
      distanceKm,
      duration: cp.durationFromPrev,
      deltaM,
    };
  });

  const samples: ElevationSample[] = [];
  const usingDenseGpxElevation =
    map.trackPoints.length >= 2 &&
    map.trackPoints.filter((p) => typeof p.ele === 'number').length >= 2;

  let gpxDistanceTotal = 0;
  if (usingDenseGpxElevation) {
    let dist = 0;
    const stride = Math.max(1, Math.floor(map.trackPoints.length / 120));
    map.trackPoints.forEach((pt, idx) => {
      if (idx > 0) {
        const prev = map.trackPoints[idx - 1];
        dist += haversineKm(prev.lat, prev.lng, pt.lat, pt.lng);
      }
      if (typeof pt.ele === 'number' && (idx % stride === 0 || idx === map.trackPoints.length - 1)) {
        samples.push({
          distanceKm: Number(dist.toFixed(2)),
          elevationM: Math.round(pt.ele),
          lat: pt.lat,
          lng: pt.lng,
        });
      }
    });
    gpxDistanceTotal = Number(dist.toFixed(1));
  } else {
    validCheckpoints.forEach((cp) => {
      if (typeof cp.elevationM === 'number') {
        samples.push({
          distanceKm: checkpointCumulativeKm[cp.id] ?? 0,
          elevationM: Math.round(cp.elevationM),
          lat: cp.lat,
          lng: cp.lng,
          checkpointId: cp.id,
          checkpointName: cp.name,
        });
      }
    });
  }

  const hasElevation = samples.length >= 2;
  let startElevationM: number | null = map.startingElevationM ?? null;
  let maxElevationM: number | null = map.maxElevationM ?? null;
  let minElevationM: number | null = map.minElevationM ?? null;
  let totalGainM: number | null = map.estimatedGainM ?? null;
  let totalLossM: number | null = map.estimatedLossM ?? null;

  if (hasElevation) {
    const eles = samples.map((s) => s.elevationM);
    startElevationM = samples[0].elevationM;
    maxElevationM = Math.max(...eles);
    minElevationM = Math.min(...eles);
    let gain = 0;
    let loss = 0;
    for (let i = 1; i < samples.length; i += 1) {
      const diff = samples[i].elevationM - samples[i - 1].elevationM;
      if (diff > 0) gain += diff;
      else loss += Math.abs(diff);
    }
    if (usingDenseGpxElevation || totalGainM === null) totalGainM = Math.round(gain);
    if (usingDenseGpxElevation || totalLossM === null) totalLossM = Math.round(loss);
  }

  const totalDistanceKm = usingDenseGpxElevation
    ? gpxDistanceTotal
    : map.documentedDistanceKm !== null
      ? map.documentedDistanceKm
      : validCheckpoints.length >= 2
        ? Number(runningKm.toFixed(1))
        : null;

  return {
    hasCoordinates,
    hasElevation,
    isApproximateElevation: !usingDenseGpxElevation,
    isApproximateDistance: map.verificationLevel !== 'verified_gpx',
    totalDistanceKm,
    startElevationM,
    maxElevationM,
    minElevationM,
    totalGainM,
    totalLossM,
    checkpointCumulativeKm,
    samples,
    legChanges,
  };
}

export function samplePointAtDistance(
  samples: ElevationSample[],
  targetKm: number,
): ElevationSample | null {
  if (samples.length === 0) return null;
  if (samples.length === 1 || targetKm <= samples[0].distanceKm) return samples[0];
  const last = samples[samples.length - 1];
  if (targetKm >= last.distanceKm) return last;
  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    if (targetKm >= a.distanceKm && targetKm <= b.distanceKm) {
      const span = b.distanceKm - a.distanceKm || 1;
      const t = (targetKm - a.distanceKm) / span;
      return {
        distanceKm: Number(targetKm.toFixed(2)),
        elevationM: Math.round(a.elevationM + (b.elevationM - a.elevationM) * t),
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
        checkpointId: t < 0.1 ? a.checkpointId : t > 0.9 ? b.checkpointId : undefined,
        checkpointName: t < 0.1 ? a.checkpointName : t > 0.9 ? b.checkpointName : undefined,
      };
    }
  }
  return last;
}

export function getDifficultyBadgeStyle(difficulty: RouteDifficultyClass): {
  bg: string;
  text: string;
  border: string;
} {
  switch (difficulty) {
    case 'Easy':
      return {
        bg: 'bg-[#244B36]/12 dark:bg-[#82C49E]/18',
        text: 'text-[#1E422F] dark:text-[#98D9B3]',
        border: 'border-[#244B36]/30 dark:border-[#82C49E]/35',
      };
    case 'Moderate':
      return {
        bg: 'bg-[#B68A5C]/18 dark:bg-[#C09366]/20',
        text: 'text-[#6B431B] dark:text-[#E6BE93]',
        border: 'border-[#B68A5C]/45 dark:border-[#C09366]/45',
      };
    case 'Difficult':
      return {
        bg: 'bg-[#9A4B22]/15 dark:bg-[#E08A5E]/18',
        text: 'text-[#7C3614] dark:text-[#F2AC88]',
        border: 'border-[#9A4B22]/35 dark:border-[#E08A5E]/40',
      };
    case 'Very Difficult':
      return {
        bg: 'bg-[#A62626]/14 dark:bg-[#E06B6B]/20',
        text: 'text-[#871B1B] dark:text-[#F4A0A0]',
        border: 'border-[#A62626]/35 dark:border-[#E06B6B]/40',
      };
  }
}

export function getTrailStatusMeta(status: TrailStatus): {
  label: string;
  icon: string;
  className: string;
} {
  switch (status) {
    case 'advisory_required':
      return {
        label: 'Seasonal — Check Local Advisory',
        icon: 'info',
        className:
          'bg-surface-container text-on-surface border-outline-variant',
      };
    case 'caution':
      return {
        label: 'Caution Advised',
        icon: 'warning',
        className:
          'bg-[#B68A5C]/20 text-[#663E17] dark:text-[#E9C196] border-[#B68A5C]/50',
      };
    case 'closed':
      return {
        label: 'Temporarily Closed',
        icon: 'block',
        className:
          'bg-[#A62626]/15 text-[#8A1C1C] dark:text-[#F4A2A2] border-[#A62626]/40',
      };
    case 'maintenance':
      return {
        label: 'Under Maintenance',
        icon: 'construction',
        className:
          'bg-[#7D4F24]/15 text-[#663E17] dark:text-[#E9C196] border-[#7D4F24]/40',
      };
  }
}

export function getVerificationMeta(level: VerificationLevel): {
  label: string;
  shortLabel: string;
  icon: string;
  className: string;
} {
  switch (level) {
    case 'verified_gpx':
      return {
        label: 'Verified GPX Route Track',
        shortLabel: 'Verified GPX',
        icon: 'verified',
        className:
          'bg-[#244B36]/12 dark:bg-[#82C49E]/18 text-[#1D402E] dark:text-[#98D9B3] border-[#244B36]/30 dark:border-[#82C49E]/35',
      };
    case 'reference_waypoints':
      return {
        label: 'Reference Waypoint Corridor (Approx.)',
        shortLabel: 'Reference Waypoints',
        icon: 'location_searching',
        className:
          'bg-secondary-container text-on-secondary-container border-outline-variant',
      };
    case 'unverified':
      return {
        label: 'Navigation Data Not Yet Verified',
        shortLabel: 'Unverified Data',
        icon: 'help_outline',
        className:
          'bg-surface-container text-on-surface-variant border-outline-variant',
      };
  }
}

export const ROUTE_SAFETY_DISCLAIMER =
  'Safety Notice: Trail maps, reference waypoints, elevation figures, and GPX downloads are for trip planning only and do not replace a licensed local guide, official forest department advisories, current weather/avalanche checks, or proper mountain preparation. Route lines marked "Reference Waypoints" connect real landmark coordinates rather than every footpath switchback.';

export const DEFAULT_TRAIL_MAPS: Record<string, TrailMapRecord> = {
  sandakphu: {
    routeId: 'sandakphu-manebhanjan-west-bengal',
    destinationId: 'sandakphu',
    name: 'Sandakphu Trek',
    region: 'Singalila National Park, Darjeeling',
    state: 'West Bengal',
    overview:
      'Classic ridgeline trail ascending from Manebhanjan along the Indo–Nepal border through rhododendron and bamboo forests to Sandakphu (3,636 m), the highest peak in West Bengal. Commonly walked along the trekking footpath intersecting the historic Land Rover track.',
    routeType: 'Out-and-Back',
    difficulty: 'Moderate',
    difficultyRationale:
      'Long daily walking distances with steady climbs and a steep final ascent from Bikheybhanjang to Sandakphu (~360 m gain over ~4 km). Non-technical trail with teahouse stays along the corridor.',
    typicalDuration: '5–6 Days (including return via Srikhola or same route)',
    documentedDistanceKm: 32,
    distanceNote: 'Approx. 32 km one-way Manebhanjan to Sandakphu by walking trail (straight-line distance between reference waypoints is shorter).',
    startingElevationM: 1928,
    maxElevationM: 3636,
    minElevationM: 1928,
    elevationSourceNote: 'Approximate elevations from published Singalila National Park & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Singalila National Park normally closes during peak monsoon (mid-June to mid-September). Mandatory guide & entry permit check at Manebhanjan.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & published Darjeeling Himalayan reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'March–May (rhododendron bloom) and October–December (clearest Himalayan visibility). Closed in monsoon.',
    majorAscents: [
      'Manebhanjan (1,928 m) to Chitrey (2,270 m): Steep initial climb.',
      'Chitrey to Tumling (2,970 m): Sustained ridge climb via Meghma.',
      'Kalipokhri (3,108 m) to Sandakphu (3,636 m): Steep final 4 km push from Bikheybhanjang.',
    ],
    difficultTerrain: [
      'Cobblestoned and rocky jeep-track sections hard on knees during descent.',
      'Exposed border ridge susceptible to strong cold winds and sudden fog.',
      'Possible icy patches in late December through February.',
    ],
    weatherConsiderations: [
      'Rapid afternoon fog frequently reduces visibility to a few metres.',
      'Sub-zero nighttime temperatures at Sandakphu from November to March.',
    ],
    safetyWarnings: [
      'Hiring a registered local guide at Manebhanjan is mandatory under Singalila National Park rules.',
      'Carry valid government photo ID for West Bengal Forest Dept & SSB border checkposts (Gairibas / Meghma).',
      'Watch for altitude headache or nausea above 3,000 m; ascend gradually and stay hydrated.',
    ],
    exitPoints: [
      'Tumling — Land Rover track access back to Manebhanjan (subject to road conditions).',
      'Gairibas — Motorable rough track link to Manebhanjan and SSB checkpost.',
      'Srikhola — Common descent exit trailhead with jeep connectivity to Darjeeling/NJP.',
    ],
    checkpoints: [
      {
        id: 'sdk-manebhanjan',
        name: 'Manebhanjan',
        kind: 'start',
        location: 'Darjeeling District, West Bengal',
        lat: 26.9881,
        lng: 88.1206,
        gpsVerified: true,
        elevationM: 1928,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description:
          'Primary roadhead and permit hub for the Singalila National Park treks, situated on the Indo–Nepal border ~26 km west of Darjeeling.',
        facilities: ['Guide association desk', 'Forest entry permit counter', 'Local shops & eateries', 'Shared jeep stand'],
        accommodation: 'Small guesthouses and homestays in town.',
      },
      {
        id: 'sdk-chitrey',
        name: 'Chitrey Monastery',
        kind: 'landmark',
        location: 'Indo–Nepal Border Ridge, West Bengal',
        lat: 26.9993,
        lng: 88.1112,
        gpsVerified: true,
        elevationM: 2270,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '1.5–2 hrs (approx.)',
        description:
          'Quiet hillside hamlet featuring a small monastery and open views looking back toward Darjeeling after the first steep climb.',
        facilities: ['Tea stall (seasonal)', 'Rest area near monastery'],
        accommodation: 'Limited basic homestays.',
      },
      {
        id: 'sdk-meghma',
        name: 'Meghma',
        kind: 'emergency',
        location: 'Indo–Nepal Border',
        lat: 27.0185,
        lng: 88.0882,
        gpsVerified: true,
        elevationM: 2600,
        distanceFromPrevKm: 6.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'Misty border settlement and trail fork where the SSB checkpost registers trekkers. Access point for the rough jeep track.',
        facilities: ['SSB border checkpost', 'Tea stalls (seasonal)', 'Jeep track junction'],
        accommodation: 'A few simple lodges and a monastery nearby.',
      },
      {
        id: 'sdk-tumling',
        name: 'Tumling',
        kind: 'village',
        location: 'Ilam District (Nepal border hamlet)',
        lat: 27.0315,
        lng: 88.0695,
        gpsVerified: true,
        elevationM: 2970,
        distanceFromPrevKm: 2.0,
        durationFromPrev: '45–60 min (approx.)',
        description:
          'Popular first overnight hamlet on the ridge offering wide sunrise views of the Kangchenjunga massif in clear weather.',
        facilities: ['Teahouses & dining halls', 'Charging points (often paid/solar)', 'Rough vehicle track'],
        accommodation: 'Multiple local homestays and trekkers’ lodges.',
      },
      {
        id: 'sdk-gairibas',
        name: 'Gairibas',
        kind: 'emergency',
        location: 'Singalila National Park, West Bengal',
        lat: 27.051,
        lng: 88.0345,
        gpsVerified: true,
        elevationM: 2621,
        distanceFromPrevKm: 9.0,
        durationFromPrev: '3–3.5 hrs (approx.)',
        description:
          'Forested hollow reached after descending from Joubari/Tumling. Major forest & SSB checkpost where permits are inspected again.',
        facilities: ['Forest & SSB checkpost', 'Trekkers’ canteen (seasonal)', 'Drinking water refill (treat before use)'],
        accommodation: 'GTA trekkers’ hut and basic homestays (verify seasonal opening).',
        waterNote: 'Refill at lodges; boil or filter stream/tap water.',
      },
      {
        id: 'sdk-kalipokhri',
        name: 'Kalipokhri',
        kind: 'village',
        location: 'Indo–Nepal Border Ridge',
        lat: 27.0748,
        lng: 88.0156,
        gpsVerified: true,
        elevationM: 3108,
        distanceFromPrevKm: 6.0,
        durationFromPrev: '2.5–3 hrs (approx.)',
        description:
          'Small settlement named after its sacred dark-water alpine pond ringed by prayer flags.',
        facilities: ['Teahouses & basic dining', 'Rest stop'],
        accommodation: 'Basic wooden lodges and homestays.',
      },
      {
        id: 'sdk-bikhey',
        name: 'Bikheybhanjang',
        kind: 'water',
        location: 'Singalila Ridge Valley',
        lat: 27.0933,
        lng: 88.0061,
        gpsVerified: true,
        elevationM: 3275,
        distanceFromPrevKm: 2.0,
        durationFromPrev: '45 min (approx.)',
        description:
          'Short dip before the steepest climb of the route ("Valley of Poison", referencing wild aconite plants). Last tea/water refill before Sandakphu.',
        facilities: ['Seasonal tea shop', 'Water refill available at shop (treat/boil)'],
        accommodation: 'Limited basic huts.',
        waterNote: 'Carry at least 1.5–2 L from here for the steep climb to Sandakphu.',
      },
      {
        id: 'sdk-sandakphu',
        name: 'Sandakphu Summit',
        kind: 'destination',
        location: 'Singalila National Park, West Bengal',
        lat: 27.1059,
        lng: 88.0018,
        gpsVerified: true,
        elevationM: 3636,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'Highest peak in West Bengal (3,636 m), renowned for clear-day panoramas spanning the Kangchenjunga massif (Sleeping Buddha), Everest, Lhotse, and Makalu.',
        facilities: ['Viewpoint terrace', 'Seasonal teahouses', 'Solar/limited power'],
        accommodation: 'GTA trekkers’ hut and private lodges (advance booking advisable in peak season).',
        photoUrl: IMAGES.sandakphu,
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Singalila Ridge', kind: 'ridge', lat: 27.065, lng: 88.022 },
      { name: 'Mechi Valley (Nepal)', kind: 'valley', lat: 27.03, lng: 87.985 },
      { name: 'Rammam Valley', kind: 'valley', lat: 27.088, lng: 88.082 },
      {
        name: 'Rammam Stream (approx.)',
        kind: 'river',
        lat: 27.105,
        lng: 88.085,
        path: [
          [27.118, 88.032],
          [27.105, 88.062],
          [27.092, 88.095],
          [27.082, 88.128],
        ],
      },
    ],
  },

  singalila: {
    routeId: 'singalila-sandakphu-phalut-west-bengal',
    destinationId: 'singalila',
    name: 'Singalila Ridge (Sandakphu–Phalut)',
    region: 'Singalila National Park, Darjeeling',
    state: 'West Bengal',
    overview:
      'Extended high-ridge traverse continuing north from Sandakphu across rolling alpine meadows via Sabargram to Phalut (3,600 m, tri-junction near West Bengal, Sikkim & Nepal), descending through Gorkhey to Srikhola.',
    routeType: 'Point-to-Point',
    difficulty: 'Moderate',
    difficultyRationale:
      'Long ridgeline stage between Sandakphu and Phalut (~21 km) with limited shelter in between, followed by a sustained forest descent from Phalut to Gorkhey and Srikhola.',
    typicalDuration: '6–7 Days',
    documentedDistanceKm: 78,
    distanceNote: 'Approx. 78 km end-to-end Manebhanjan → Sandakphu → Phalut → Gorkhey → Srikhola by trekking trail.',
    startingElevationM: 1928,
    maxElevationM: 3636,
    minElevationM: 1900,
    elevationSourceNote: 'Approximate elevations from published Singalila National Park & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Monsoon closure typically mid-June to mid-September. Registered local guide & park permit required.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & published Singalila National Park reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'March–May and October–December.',
    majorAscents: [
      'Manebhanjan (1,928 m) to Tumling (2,970 m).',
      'Gairibas (2,621 m) to Sandakphu (3,636 m).',
      'Rolling exposed climbs between Sabargram and Phalut (3,600 m).',
    ],
    difficultTerrain: [
      'Very long exposed stretch between Sandakphu and Phalut with high winds and scarce water.',
      'Steep downhill descent through dense forest from Phalut (3,600 m) to Gorkhey (2,300 m).',
    ],
    weatherConsiderations: [
      'Little windbreak along the open ridge; strong crosswinds and cold drops after sunset.',
      'Frequent morning clarity followed by afternoon cloud build-up.',
    ],
    safetyWarnings: [
      'Carry sufficient drinking water and warm layers between Sandakphu and Phalut (~21 km).',
      'Do not wander off the marked border ridge trail in dense mist.',
    ],
    exitPoints: [
      'Sandakphu / Gairibas — Rough jeep road access back to Manebhanjan.',
      'Gorkhey — Footpath exit onward to Srikhola or Rammam roadheads.',
      'Srikhola — Roadhead with shared vehicles to Darjeeling and Siliguri/NJP.',
    ],
    checkpoints: [
      {
        id: 'sng-manebhanjan',
        name: 'Manebhanjan',
        kind: 'start',
        location: 'Darjeeling District, West Bengal',
        lat: 26.9881,
        lng: 88.1206,
        gpsVerified: true,
        elevationM: 1928,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description: 'Official trailhead, guide association hub, and permit gate for the Singalila Ridge.',
        facilities: ['Permit counter', 'Guide desk', 'Shops & transport'],
        accommodation: 'Town lodges and homestays.',
      },
      {
        id: 'sng-tumling',
        name: 'Tumling',
        kind: 'village',
        location: 'Indo–Nepal Border',
        lat: 27.0315,
        lng: 88.0695,
        gpsVerified: true,
        elevationM: 2970,
        distanceFromPrevKm: 11.0,
        durationFromPrev: '4.5–5.5 hrs (approx.)',
        description: 'Ridge hamlet and first standard halt with panoramic northern mountain views.',
        facilities: ['Teahouses', 'Solar charging (limited)'],
        accommodation: 'Local homestays and lodges.',
      },
      {
        id: 'sng-kalipokhri',
        name: 'Kalipokhri',
        kind: 'village',
        location: 'Indo–Nepal Border',
        lat: 27.0748,
        lng: 88.0156,
        gpsVerified: true,
        elevationM: 3108,
        distanceFromPrevKm: 15.0,
        durationFromPrev: '5.5–6.5 hrs (approx.)',
        description: 'Border hamlet situated beside a small dark-water sacred pond.',
        facilities: ['Teahouses', 'Rest stop'],
        accommodation: 'Basic lodges.',
      },
      {
        id: 'sng-sandakphu',
        name: 'Sandakphu',
        kind: 'viewpoint',
        location: 'Singalila National Park, West Bengal',
        lat: 27.1059,
        lng: 88.0018,
        gpsVerified: true,
        elevationM: 3636,
        distanceFromPrevKm: 6.0,
        durationFromPrev: '3 hrs (approx.)',
        description: 'Highest point on the traverse and starting waypoint for the open high-ridge walk toward Phalut.',
        facilities: ['Viewpoint', 'Teahouses (seasonal)'],
        accommodation: 'GTA hut and private lodges.',
        photoUrl: IMAGES.singalila,
      },
      {
        id: 'sng-sabargram',
        name: 'Sabargram',
        kind: 'campsite',
        location: 'Singalila Ridge, West Bengal',
        lat: 27.167,
        lng: 88.0145,
        gpsVerified: true,
        elevationM: 3535,
        distanceFromPrevKm: 14.0,
        durationFromPrev: '4.5–5.5 hrs (approx.)',
        description: 'Remote exposed ridge junction commonly used to break the long walk between Sandakphu and Phalut.',
        facilities: ['Minimal seasonal shelter — confirm availability locally'],
        accommodation: 'Basic trekkers’ hut (seasonal/limited capacity).',
      },
      {
        id: 'sng-phalut',
        name: 'Phalut',
        kind: 'destination',
        location: 'Singalila National Park, West Bengal',
        lat: 27.2064,
        lng: 88.019,
        gpsVerified: true,
        elevationM: 3600,
        distanceFromPrevKm: 7.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description: 'Sweeping bald grassy crest offering an even closer front-row vantage of Kangchenjunga and the Sikkim peaks.',
        facilities: ['Viewpoint ridge', 'Basic kitchen/shelter (seasonal)', 'SSB post nearby'],
        accommodation: 'GTA trekkers’ hut (verify opening ahead of visit).',
      },
      {
        id: 'sng-gorkhey',
        name: 'Gorkhey',
        kind: 'village',
        location: 'Darjeeling District, West Bengal',
        lat: 27.1856,
        lng: 88.068,
        gpsVerified: true,
        elevationM: 2300,
        distanceFromPrevKm: 13.0,
        durationFromPrev: '4.5–5.5 hrs descent (approx.)',
        description: 'Peaceful pine-fringed valley village beside the Gorkhey Khola stream marking the border with Sikkim.',
        facilities: ['Homestay meals', 'Fresh stream water (treat before drinking)'],
        accommodation: 'Warm family-run homestays.',
      },
      {
        id: 'sng-srikhola',
        name: 'Srikhola',
        kind: 'emergency',
        location: 'Darjeeling District, West Bengal',
        lat: 27.1319,
        lng: 88.075,
        gpsVerified: true,
        elevationM: 1900,
        distanceFromPrevKm: 12.0,
        durationFromPrev: '4–5 hrs (approx.)',
        description: 'Finishing riverside village and roadhead with vehicle pickup back toward Darjeeling and Siliguri/NJP.',
        facilities: ['Roadhead jeep stand', 'Small shops & eateries'],
        accommodation: 'Riverside lodges and GTA hut.',
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Singalila Ridge', kind: 'ridge', lat: 27.145, lng: 88.008 },
      { name: 'West Sikkim Foothills', kind: 'valley', lat: 27.21, lng: 88.085 },
      {
        name: 'Gorkhey / Rammam Khola (approx.)',
        kind: 'river',
        lat: 27.16,
        lng: 88.074,
        path: [
          [27.215, 88.062],
          [27.186, 88.069],
          [27.155, 88.073],
          [27.12, 88.088],
        ],
      },
    ],
  },

  goechala: {
    routeId: 'goechala-yuksom-sikkim',
    destinationId: 'goechala',
    name: 'Goechala Trek',
    region: 'Khangchendzonga National Park, West Sikkim',
    state: 'Sikkim',
    overview:
      'High-altitude Himalayan expedition starting from historic Yuksom and climbing along the Rathong and Prek Chu valleys through dense temperate forest, Dzongri meadows, Thansing, and Samiti Lake to Goechala Viewpoint 1.',
    routeType: 'Out-and-Back',
    difficulty: 'Very Difficult',
    difficultyRationale:
      'Sustained multi-day altitude exposure above 4,000 m, steep continuous climbs (especially Bakhim–Phedang and Kokchurang), pre-dawn summit push above 4,600 m, and full tented expedition camping with no road exits.',
    typicalDuration: '9–10 Days (including acclimatization at Dzongri)',
    documentedDistanceKm: 90,
    distanceNote: 'Approx. 45 km one-way (~90 km round-trip) Yuksom to Goechala Viewpoint 1 via walking trail.',
    startingElevationM: 1780,
    maxElevationM: 4600,
    minElevationM: 1780,
    elevationSourceNote: 'Approximate elevations from Sikkim Forest Dept route notes & SRTM reference data. Note: Civilian trekkers are restricted to Goechala Viewpoint 1 (~4,600 m).',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Permits strictly regulated by Sikkim Forest Department. Solo trekking is not permitted; registered operator/guide required. Confirm whether Viewpoint 1 is currently open.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & Khangchendzonga National Park reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'April–May and late September–November. Closed in winter heavy snow & monsoon.',
    majorAscents: [
      'Sachen (2,200 m) to Tshoka (3,005 m) via steep switchbacks above Prek Chu bridge.',
      'Tshoka (3,005 m) to Dzongri (4,020 m) via Phedang — over 1,000 m single-day gain.',
      'Lamuney (4,180 m) to Goechala Viewpoint 1 (~4,600 m) — cold pre-dawn moraine climb.',
    ],
    difficultTerrain: [
      'Long steep forest staircases and slippery wooden log paths when wet or muddy.',
      'Loose glacial moraine and rocky sections beyond Samiti Lake.',
      'Cold high-altitude river valley winds at Thansing and Lamuney.',
    ],
    weatherConsiderations: [
      'Sub-zero temperatures (-5°C to -12°C possible) at Dzongri, Thansing, and Lamuney.',
      'Sudden afternoon snow, sleet, or hail even in April and October.',
    ],
    safetyWarnings: [
      'High risk of Acute Mountain Sickness (AMS). Always take an acclimatization day at Dzongri.',
      'No motorable rescue road anywhere past Yuksom; evacuation relies on descent on foot/yak/porter.',
      'Respect Khangchendzonga National Park UNESCO rules — Samiti Lake is sacred; do not touch or pollute the water.',
    ],
    exitPoints: [
      'Yuksom is the sole motorable roadhead and exit point; all retreats retrace back via Tshoka and Sachen.',
    ],
    checkpoints: [
      {
        id: 'gc-yuksom',
        name: 'Yuksom',
        kind: 'start',
        location: 'Gyalshing District, West Sikkim',
        lat: 27.3724,
        lng: 88.2216,
        gpsVerified: true,
        elevationM: 1780,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description:
          'First capital of Sikkim and the sole base village for both the Dzongri and Goechala treks. Forest checkpost verifies permits and waste deposits.',
        facilities: ['Forest Dept checkpost', 'Local shops & cafes', 'Basic primary health center nearby', 'Shared jeeps'],
        accommodation: 'Homestays and guesthouses.',
      },
      {
        id: 'gc-sachen',
        name: 'Sachen',
        kind: 'campsite',
        location: 'Khangchendzonga National Park',
        lat: 27.412,
        lng: 88.2098,
        gpsVerified: true,
        elevationM: 2200,
        distanceFromPrevKm: 8.0,
        durationFromPrev: '4–5 hrs (approx.)',
        description:
          'Small wooded clearing reached after crossing suspension bridges over the Pha Khola, Tshushay Khola, and Mentogang Khola streams.',
        facilities: ['Designated tent clearing', 'Basic trekkers’ hut frame'],
        accommodation: 'Tented camping (bring/arrange via licensed operator).',
      },
      {
        id: 'gc-tshoka',
        name: 'Tshoka',
        kind: 'campsite',
        location: 'Khangchendzonga National Park',
        lat: 27.4418,
        lng: 88.183,
        gpsVerified: true,
        elevationM: 3005,
        distanceFromPrevKm: 7.0,
        durationFromPrev: '4–5 hrs (approx.)',
        description:
          'Former Tibetan settlement on an open terraced slope surrounded by rhododendrons with first major views of Pandim and Tenzingkhang.',
        facilities: ['Forest trekkers’ hut', 'Designated camping terraces', 'Small monastery'],
        accommodation: 'Tents or basic wooden trekkers’ hut.',
      },
      {
        id: 'gc-phedang',
        name: 'Phedang',
        kind: 'landmark',
        location: 'Khangchendzonga National Park',
        lat: 27.465,
        lng: 88.1738,
        gpsVerified: true,
        elevationM: 3650,
        distanceFromPrevKm: 5.0,
        durationFromPrev: '3–3.5 hrs (approx.)',
        description:
          'Wind-swept alpine clearing emerging above the dense rhododendron belt; customary midday lunch halt between Tshoka and Dzongri.',
        facilities: ['Open rest shelter (unmanned)'],
        accommodation: 'Day stop only; no standard overnight camp.',
      },
      {
        id: 'gc-dzongri',
        name: 'Dzongri',
        kind: 'campsite',
        location: 'Khangchendzonga National Park',
        lat: 27.484,
        lng: 88.161,
        gpsVerified: true,
        elevationM: 4020,
        distanceFromPrevKm: 4.5,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'High alpine pasture above treeline where trekkers spend an essential acclimatization day and hike up to Dzongri Top at dawn.',
        facilities: ['Designated camping area', 'Basic trekkers’ hut'],
        accommodation: 'Tented camping or basic hut.',
        photoUrl: IMAGES.dzongri,
      },
      {
        id: 'gc-kokchurang',
        name: 'Kokchurang',
        kind: 'water',
        location: 'Prek Chu Valley, West Sikkim',
        lat: 27.5152,
        lng: 88.1755,
        gpsVerified: true,
        elevationM: 3700,
        distanceFromPrevKm: 6.5,
        durationFromPrev: '3.5–4 hrs (approx.)',
        description:
          'Riverside clearing in the Prek Chu valley reached after a steep forested descent from the Dzongri ridge.',
        facilities: ['Prek Chu footbridge', 'Trekkers’ hut shelter', 'Glacial stream (treat/boil before drinking)'],
        accommodation: 'Often used as a return-leg campsite.',
        waterNote: 'Glacial water must be filtered/boiled before use.',
      },
      {
        id: 'gc-thansing',
        name: 'Thansing',
        kind: 'campsite',
        location: 'Prek Chu Valley, West Sikkim',
        lat: 27.526,
        lng: 88.184,
        gpsVerified: true,
        elevationM: 3930,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '1.5–2 hrs (approx.)',
        description:
          'Expansive grassy alpine meadow nestled directly beneath the dramatic ice face of Mount Pandim.',
        facilities: ['Designated meadow camp', 'Basic wooden hut'],
        accommodation: 'Tented camping.',
      },
      {
        id: 'gc-lamuney',
        name: 'Lamuney',
        kind: 'campsite',
        location: 'Upper Prek Chu Valley, West Sikkim',
        lat: 27.5528,
        lng: 88.1846,
        gpsVerified: true,
        elevationM: 4180,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '2 hrs (approx.)',
        description:
          'Cold, high-altitude staging campsite used before the pre-dawn ascent toward Samiti Lake and Goechala Viewpoint 1.',
        facilities: ['Designated camping ground (no permanent services)'],
        accommodation: 'Tented camping only.',
      },
      {
        id: 'gc-samiti',
        name: 'Samiti Lake',
        kind: 'landmark',
        location: 'Khangchendzonga National Park',
        lat: 27.5715,
        lng: 88.1856,
        gpsVerified: true,
        elevationM: 4290,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '1.5–2 hrs (approx.)',
        description:
          'Sacred emerald-teal glacial tarn set in a moraine amphitheatre reflecting Mount Pandim in still morning air.',
        facilities: ['Sacred heritage site — camping prohibited directly on shore'],
      },
      {
        id: 'gc-vp1',
        name: 'Goechala Viewpoint 1',
        kind: 'destination',
        location: 'Khangchendzonga National Park, West Sikkim',
        lat: 27.5905,
        lng: 88.1876,
        gpsVerified: true,
        elevationM: 4600,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'Permitted high turnaround point (~4,600 m) presenting monumental sunrise views of the southeast face of Mount Kangchenjunga (8,586 m).',
        facilities: ['Prayer-flag crest (no shelter or water)'],
        photoUrl: IMAGES.goechala,
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Mt. Pandim', kind: 'peak', lat: 27.5778, lng: 88.2197, elevationM: 6691 },
      { name: 'Dzongri Top', kind: 'peak', lat: 27.4936, lng: 88.1526, elevationM: 4200 },
      { name: 'Samiti Lake', kind: 'lake', lat: 27.5715, lng: 88.1856, elevationM: 4290 },
      {
        name: 'Prek Chu River (approx.)',
        kind: 'river',
        lat: 27.49,
        lng: 88.19,
        path: [
          [27.572, 88.186],
          [27.526, 88.185],
          [27.515, 88.176],
          [27.455, 88.198],
          [27.422, 88.212],
          [27.38, 88.208],
        ],
      },
    ],
  },

  dzongri: {
    routeId: 'dzongri-yuksom-sikkim',
    destinationId: 'dzongri',
    name: 'Dzongri Trek',
    region: 'Khangchendzonga National Park, West Sikkim',
    state: 'Sikkim',
    overview:
      'Shorter high-altitude route sharing the iconic opening trail of Goechala from Yuksom through mossy oak and rhododendron forests to the sweeping ridge of Dzongri Top (~4,200 m).',
    routeType: 'Out-and-Back',
    difficulty: 'Difficult',
    difficultyRationale:
      'Steep altitude climb from 1,780 m (Yuksom) to ~4,200 m (Dzongri Top) in 3–4 days requires careful pacing and acclimatization. Remote national park camping with no intermediate road exits.',
    typicalDuration: '5–6 Days',
    documentedDistanceKm: 52,
    distanceNote: 'Approx. 26 km one-way (~52 km round-trip) Yuksom to Dzongri Top by walking trail.',
    startingElevationM: 1780,
    maxElevationM: 4200,
    minElevationM: 1780,
    elevationSourceNote: 'Approximate elevations from published Sikkim Forest Dept & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Khangchendzonga National Park permits & licensed guide mandatory from Yuksom.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & Khangchendzonga National Park reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'March–May (rhododendrons) and October–November.',
    majorAscents: [
      'Sachen (2,200 m) to Tshoka (3,005 m): Relentless uphill after Bakhim.',
      'Tshoka (3,005 m) to Dzongri (4,020 m): Steep ~1,015 m climb via Phedang.',
      'Pre-dawn ridge push from Dzongri Camp (4,020 m) to Dzongri Top (~4,200 m).',
    ],
    difficultTerrain: [
      'Wet wooden boardwalk logs and stone steps through Deorali–Phedang rhododendron forest.',
      'Cold, steep footing before sunrise to Dzongri Top.',
    ],
    weatherConsiderations: [
      'Frequent rain/mist in lower forests; freezing nights near or below 0°C at Dzongri.',
      'Afternoon clouds often obscure peaks after 9–10 AM.',
    ],
    safetyWarnings: [
      'Monitor closely for altitude sickness when climbing above Tshoka (3,005 m).',
      'Mandatory registered guide; carry national park entry permit copies.',
    ],
    exitPoints: [
      'Retrace route back to Yuksom via Phedang, Tshoka, and Sachen.',
    ],
    checkpoints: [
      {
        id: 'dz-yuksom',
        name: 'Yuksom',
        kind: 'start',
        location: 'Gyalshing District, West Sikkim',
        lat: 27.3724,
        lng: 88.2216,
        gpsVerified: true,
        elevationM: 1780,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description: 'Base village and forest checkpost for entering Khangchendzonga National Park.',
        facilities: ['Forest checkpost', 'Local shops', 'Transport stand'],
        accommodation: 'Homestays and guesthouses.',
      },
      {
        id: 'dz-sachen',
        name: 'Sachen',
        kind: 'campsite',
        location: 'Khangchendzonga National Park',
        lat: 27.412,
        lng: 88.2098,
        gpsVerified: true,
        elevationM: 2200,
        distanceFromPrevKm: 8.0,
        durationFromPrev: '4–5 hrs (approx.)',
        description: 'Quiet forested river-valley campsite along the initial approach.',
        facilities: ['Designated tent clearing'],
        accommodation: 'Tented camping.',
      },
      {
        id: 'dz-tshoka',
        name: 'Tshoka',
        kind: 'campsite',
        location: 'Khangchendzonga National Park',
        lat: 27.4418,
        lng: 88.183,
        gpsVerified: true,
        elevationM: 3005,
        distanceFromPrevKm: 7.0,
        durationFromPrev: '4–5 hrs (approx.)',
        description: 'Scenic terraced clearing and second night halt above Bakhim.',
        facilities: ['Basic trekkers’ hut', 'Camping terraces'],
        accommodation: 'Tents or basic wooden hut.',
      },
      {
        id: 'dz-phedang',
        name: 'Phedang',
        kind: 'landmark',
        location: 'Khangchendzonga National Park',
        lat: 27.465,
        lng: 88.1738,
        gpsVerified: true,
        elevationM: 3650,
        distanceFromPrevKm: 5.0,
        durationFromPrev: '3–3.5 hrs (approx.)',
        description: 'Open clearing perched above treeline; standard lunch and hydration break.',
        facilities: ['Unmanned rest shelter'],
      },
      {
        id: 'dz-camp',
        name: 'Dzongri Camp',
        kind: 'campsite',
        location: 'Khangchendzonga National Park',
        lat: 27.484,
        lng: 88.161,
        gpsVerified: true,
        elevationM: 4020,
        distanceFromPrevKm: 4.5,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description: 'High meadow camping site set amidst dwarf rhododendrons beneath the Dzongri crest.',
        facilities: ['Camping grounds', 'Basic hut'],
        accommodation: 'Tented camping or basic hut.',
      },
      {
        id: 'dz-top',
        name: 'Dzongri Top',
        kind: 'destination',
        location: 'Khangchendzonga National Park, West Sikkim',
        lat: 27.4936,
        lng: 88.1526,
        gpsVerified: true,
        elevationM: 4200,
        distanceFromPrevKm: 1.5,
        durationFromPrev: '45–60 min pre-dawn (approx.)',
        description:
          '360-degree sunrise viewpoint over Kangchenjunga, Kabru North & South, Rathong, Kokthang, Frey Peak, and Pandim.',
        facilities: ['Prayer flags & ridge viewpoint (no shelter)'],
        photoUrl: IMAGES.dzongri,
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Rathong Valley', kind: 'valley', lat: 27.445, lng: 88.148 },
      {
        name: 'Prek Chu River (approx.)',
        kind: 'river',
        lat: 27.44,
        lng: 88.202,
        path: [
          [27.505, 88.185],
          [27.455, 88.198],
          [27.422, 88.212],
          [27.38, 88.208],
        ],
      },
    ],
  },

  hampta: {
    routeId: 'hampta-pass-manali-chhatru-hp',
    destinationId: 'hampta',
    name: 'Hampta Pass Trek',
    region: 'Pir Panjal Range (Kullu to Lahaul)',
    state: 'Himachal Pradesh',
    overview:
      'Dramatic crossover trek climbing from lush green oak, maple, and glacial meadows near Jobra (above Manali) over the ~4,270 m Hampta Pass saddle into the stark, arid rain-shadow valley of Lahaul at Chhatru.',
    routeType: 'Point-to-Point',
    difficulty: 'Moderate',
    difficultyRationale:
      'Crossing a 4,270 m Himalayan saddle involves a steep climb from Balu Ka Ghera, a sharp scree/snow descent into Shea Goru, and icy glacial stream crossings.',
    typicalDuration: '4–5 Days (plus optional road trip to Chandratal if open)',
    documentedDistanceKm: 26,
    distanceNote: 'Approx. 26 km Jobra trailhead to Chhatru roadhead (excluding the Manali–Jobra and Chhatru–Manali drives).',
    startingElevationM: 2980,
    maxElevationM: 4270,
    minElevationM: 2980,
    elevationSourceNote: 'Approximate elevations from published Himachal trekking guides & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Pass & Chhatru road access depend heavily on monsoon landslides and snow clearance along the Gramphu–Batal highway. Verify locally at Manali.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & Pir Panjal reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'Mid-June to mid-September (snow bridges early season; lush meadows & wildflowers July–August).',
    majorAscents: [
      'Chika (3,080 m) to Balu Ka Ghera (3,640 m) via Jwara boulders & stream crossing.',
      'Balu Ka Ghera (3,640 m) to Hampta Pass (~4,270 m) via two steep ridges.',
    ],
    difficultTerrain: [
      'Cold barefoot glacial stream crossings near Jwara and immediately below Shea Goru.',
      'Very steep, loose scree or snow-chute descent from Hampta Pass to Shea Goru.',
      'Moraine boulder hopping descending toward the Chandra River at Chhatru.',
    ],
    weatherConsiderations: [
      'Monsoon rain on the Kullu side (Jobra–Balu Ka Ghera) can swell streams rapidly by afternoon.',
      'Cold dry winds drop temperatures sharply at Shea Goru camp on the Lahaul side.',
    ],
    safetyWarnings: [
      'Cross glacial streams early in the morning before snowmelt raises water levels.',
      'Early-season snow bridges near the pass require microspikes/gaiters and an experienced mountain leader.',
      'Zero mobile connectivity between Jobra and Chhatru; check Lahaul highway status before departing.',
    ],
    exitPoints: [
      'Jobra — Motorable road above Prini/Manali (retreat option prior to crossing pass).',
      'Chhatru — Highway dhaba stop on the Gramphu–Kaza road (weather/BRO clearance dependent).',
    ],
    checkpoints: [
      {
        id: 'hp-jobra',
        name: 'Jobra',
        kind: 'start',
        location: 'Near Prini, Kullu Valley, HP',
        lat: 32.2562,
        lng: 77.2695,
        gpsVerified: true,
        elevationM: 2980,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description:
          'Roadhead reached via ~40 hairpin bends above Manali beside the AD Hydro project road. Short forest trail entry begins here.',
        facilities: ['Vehicle drop-off point', 'Occasional seasonal chai stall'],
      },
      {
        id: 'hp-chika',
        name: 'Chika',
        kind: 'campsite',
        location: 'Hampta Nallah, Kullu Valley, HP',
        lat: 32.2584,
        lng: 77.2952,
        gpsVerified: true,
        elevationM: 3080,
        distanceFromPrevKm: 2.5,
        durationFromPrev: '1–1.5 hrs (approx.)',
        description:
          'Green riverside meadow bordered by Rani Nallah and steep granite cliffs with seasonal waterfalls.',
        facilities: ['Open camping meadow', 'Stream water (filter/boil)'],
        accommodation: 'Tented camping only.',
      },
      {
        id: 'hp-jwara',
        name: 'Jwara',
        kind: 'water',
        location: 'Upper Hampta Valley, HP',
        lat: 32.2572,
        lng: 77.326,
        gpsVerified: true,
        elevationM: 3380,
        distanceFromPrevKm: 4.5,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'Sheltered boulder-strewn wildflower valley reached after crossing an icy side stream. Popular lunch halt.',
        facilities: ['Glacial stream crossing (exercise caution in afternoon)'],
        waterNote: 'Treat glacial stream water before drinking.',
      },
      {
        id: 'hp-balu',
        name: 'Balu Ka Ghera',
        kind: 'campsite',
        location: 'Kullu Valley, HP',
        lat: 32.2512,
        lng: 77.3504,
        gpsVerified: true,
        elevationM: 3640,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'Flat sandy basin ("bed of sand") at the foot of the Hampta Pass ascent ridge, surrounded by towering Pir Panjal walls.',
        facilities: ['Designated high camp plain'],
        accommodation: 'Tented camping only.',
      },
      {
        id: 'hp-pass',
        name: 'Hampta Pass',
        kind: 'viewpoint',
        location: 'Kullu–Lahaul Divide, HP',
        lat: 32.2442,
        lng: 77.3676,
        gpsVerified: true,
        elevationM: 4270,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '3–4 hrs ascent (approx.)',
        description:
          'Dramatic mountain col (~4,270 m) dividing verdant Kullu from barren high-altitude Lahaul & Spiti.',
        facilities: ['Exposed wind-swept pass (no shelter)'],
        photoUrl: IMAGES.hampta,
      },
      {
        id: 'hp-sheagoru',
        name: 'Shea Goru',
        kind: 'campsite',
        location: 'Lahaul Valley, HP',
        lat: 32.2666,
        lng: 77.3752,
        gpsVerified: true,
        elevationM: 3900,
        distanceFromPrevKm: 3.5,
        durationFromPrev: '2.5–3 hrs steep descent (approx.)',
        description:
          'Stark, wind-chilled alpine plain beside a braided glacial river, reached after the steep scree/snow drop off the pass.',
        facilities: ['Camping terrace beside stream (icy crossing next morning)'],
        accommodation: 'Tented camping only.',
      },
      {
        id: 'hp-chhatru',
        name: 'Chhatru',
        kind: 'destination',
        location: 'Chandra Valley, Lahaul, HP',
        lat: 32.3133,
        lng: 77.3672,
        gpsVerified: true,
        elevationM: 3360,
        distanceFromPrevKm: 7.5,
        durationFromPrev: '3.5–4.5 hrs (approx.)',
        description:
          'Confluence roadhead on the Gramphu–Kaza track in the Chandra River valley. Pickup point back to Manali (via Atal Tunnel) or optional Chandratal road excursion.',
        facilities: ['Seasonal roadside dhabas', 'Vehicle pickup point (road status dependent)'],
        accommodation: 'Basic seasonal dhaba beds / camps.',
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Pir Panjal Divide', kind: 'ridge', lat: 32.24, lng: 77.35 },
      { name: 'Lahaul / Chandra Valley', kind: 'valley', lat: 32.318, lng: 77.33 },
      {
        name: 'Chandra River (approx.)',
        kind: 'river',
        lat: 32.316,
        lng: 77.365,
        path: [
          [32.305, 77.415],
          [32.314, 77.372],
          [32.326, 77.322],
          [32.338, 77.275],
        ],
      },
    ],
  },

  triund: {
    routeId: 'triund-mcleodganj-dhauladhar-hp',
    destinationId: 'triund',
    name: 'Triund Trek',
    region: 'Dhauladhar Range, Kangra',
    state: 'Himachal Pradesh',
    overview:
      'Accessible classic ridge hike rising above McLeod Ganj and Dharamkot through oak, deodar, and rhododendron forest to the grassy saddle of Triund (~2,850 m) directly beneath the sheer walls of the Dhauladhar range.',
    routeType: 'Out-and-Back',
    difficulty: 'Easy',
    difficultyRationale:
      'Short well-defined footpath (~6 km from Gallu Devi) ideal as a beginner Himalayan hike, with a steeper final 2 km staircase section ("22 curves") requiring steady pacing.',
    typicalDuration: '1–2 Days (3.5–4.5 hrs up from Gallu Devi)',
    documentedDistanceKm: 9,
    distanceNote: 'Approx. 9 km one-way from McLeod Ganj main square (~6 km one-way if starting by taxi at Gallu Devi Temple).',
    startingElevationM: 1770,
    maxElevationM: 2850,
    minElevationM: 1770,
    elevationSourceNote: 'Approximate elevations from OpenStreetMap & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Himachal Forest Dept periodically restricts overnight pitching on the main Triund meadow — verify current camping permissions at Gallu Devi checkpost.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & Kangra Valley reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'March–June and September–December. Heavy winter snow (Jan–Feb) can close upper curves.',
    majorAscents: [
      'McLeod Ganj (1,770 m) to Gallu Devi Temple (2,100 m) road/forest climb.',
      'Final "22 curves" stone switchbacks rising ~400 m into Triund Ridge (~2,850 m).',
    ],
    difficultTerrain: [
      'Steep, uneven rocky steps along the final stretch to the ridge.',
      'Slippery mud and wet stones during monsoon showers; black ice in winter.',
    ],
    weatherConsiderations: [
      'Sudden afternoon thunderstorms and gusty ridge winds are common.',
      'Chilly temperatures after sunset even in summer months.',
    ],
    safetyWarnings: [
      'Carry at least 2 L of water; there is no reliable treated public tap on the ridge itself.',
      'Do not attempt to continue solo toward Snowline or Indrahar Pass without proper gear, permit, and guide.',
      'Pack out all plastic waste; forest entry checks bags at Gallu Devi.',
    ],
    exitPoints: [
      'Gallu Devi Temple — Taxi roadhead descending quickly to Dharamkot & McLeod Ganj.',
      'Bhagsu Nag alternate descent trail (steeper — use only in dry daylight with local advice).',
    ],
    checkpoints: [
      {
        id: 'tr-mcleod',
        name: 'McLeod Ganj',
        kind: 'start',
        location: 'Dharamshala, Kangra, HP',
        lat: 32.2426,
        lng: 76.3213,
        gpsVerified: true,
        elevationM: 1770,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description: 'Hill town hub in upper Dharamshala; taxis also shuttle hikers up to Gallu Devi Temple to shorten the walk.',
        facilities: ['Full market, ATMs & pharmacies', 'Clinics', 'Taxi stand & buses'],
        accommodation: 'Wide range of hostels, guesthouses, and hotels.',
      },
      {
        id: 'tr-gallu',
        name: 'Gallu Devi Temple',
        kind: 'emergency',
        location: 'Upper Dharamkot, HP',
        lat: 32.2547,
        lng: 76.3257,
        gpsVerified: true,
        elevationM: 2100,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '1 hr walk / 15 min taxi',
        description: 'Main pedestrian trailhead and Himachal Forest Department registration checkpost above Dharamkot.',
        facilities: ['Forest checkpost', 'Taxi drop point', 'Small cafes & snacks'],
        accommodation: 'Guesthouses nearby in Upper Dharamkot.',
      },
      {
        id: 'tr-magicview',
        name: 'Magic View Midpoint',
        kind: 'viewpoint',
        location: 'Triund Trail, Dhauladhar Foothills',
        lat: 32.2528,
        lng: 76.3408,
        gpsVerified: true,
        elevationM: 2450,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '1.5 hrs (approx.)',
        description: 'Well-known ridge rest stop roughly halfway from Gallu Devi opening views over the Kangra plains before the steeper final curves.',
        facilities: ['Seasonal tea stall & rest benches'],
      },
      {
        id: 'tr-ridge',
        name: 'Triund Ridge',
        kind: 'destination',
        location: 'Dhauladhar Range, Kangra, HP',
        lat: 32.2597,
        lng: 76.3526,
        gpsVerified: true,
        elevationM: 2850,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '1.5–2 hrs (approx.)',
        description:
          'Expansive grassy saddle balancing vast sunset views across the Kangra Valley against the towering granite wall of the Dhauladhar peaks.',
        facilities: ['Small seasonal stalls (verify active rules)', 'Forest rest house (government booking)'],
        accommodation: 'Overnight camping rules change periodically; confirm at Gallu Devi checkpost.',
        photoUrl: IMAGES.triund,
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Dhauladhar Wall (north)', kind: 'ridge', lat: 32.271, lng: 76.352 },
      { name: 'Kangra Valley (south)', kind: 'valley', lat: 32.236, lng: 76.344 },
    ],
  },

  kedarkantha: {
    routeId: 'kedarkantha-sankri-uttarkashi-uk',
    destinationId: 'kedarkantha',
    name: 'Kedarkantha Trek',
    region: 'Govind Wildlife Sanctuary, Uttarkashi',
    state: 'Uttarakhand',
    overview:
      'Popular pine-forest ridge and peak climb starting and finishing in Sankri village inside Govind Wildlife Sanctuary. Passes frozen/reflective Juda Ka Talab before cresting the 3,810 m summit pyramid with sweeping Garhwal Himalayan views.',
    routeType: 'Loop',
    difficulty: 'Moderate',
    difficultyRationale:
      'Accessible distance and clear forest trail in dry seasons (Easy–Moderate), rising to Moderate–Challenging in winter (Dec–Mar) due to snow traction needs, cold temperatures, and a steep summit ridge.',
    typicalDuration: '4–5 Days (Sankri to Sankri)',
    documentedDistanceKm: 20,
    distanceNote: 'Approx. 20 km full loop Sankri → Juda Ka Talab → Base Camp → Summit → Hargaon → Sankri.',
    startingElevationM: 1950,
    maxElevationM: 3810,
    minElevationM: 1950,
    elevationSourceNote: 'Approximate elevations from published Uttarakhand Forest Dept & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'Sanctuary entry permit required at Sankri. Winter snow conditions require microspikes, gaiters, and proper cold-weather layering.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & Govind Wildlife Sanctuary reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'December–April (classic snow trek) and May–June / October–November (clear forest trail).',
    majorAscents: [
      'Sankri (1,950 m) to Juda Ka Talab (2,775 m): Continuous steady pine forest climb.',
      'Kedarkantha Base Camp (3,425 m) to Summit (3,810 m): Steep narrow ridge push before sunrise.',
    ],
    difficultTerrain: [
      'Packed snow and icy switchbacks from December through March.',
      'Long continuous descent from the summit ridge back down to Hargaon (2,713 m).',
    ],
    weatherConsiderations: [
      'Winter nighttime lows can reach -5°C to -10°C at Base Camp.',
      'Strong windchill along the exposed final 200 m ridge below the summit.',
    ],
    safetyWarnings: [
      'Carry microspikes and gaiters whenever snow is present on the trail.',
      'Heavy peak-season crowds occur in late December–January; start early and follow guide pacing.',
      'Register entry and pay sanctuary fees at the Govind Wildlife Sanctuary desk in Sankri.',
    ],
    exitPoints: [
      'Sankri — Full motorable roadhead connected to Dehradun (~190–200 km drive); both ascent and Hargaon descent return directly here.',
    ],
    checkpoints: [
      {
        id: 'kk-sankri',
        name: 'Sankri Village',
        kind: 'start',
        location: 'Uttarkashi District, Uttarakhand',
        lat: 31.0748,
        lng: 78.1833,
        gpsVerified: true,
        elevationM: 1950,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description:
          'Traditional timber-and-stone mountain village serving as base camp for Kedarkantha and Har Ki Dun treks.',
        facilities: ['Sanctuary permit office', 'Gear rental shops', 'Small eateries', 'Roadhead to Dehradun'],
        accommodation: 'GMVN guesthouse, homestays, and small hotels.',
        photoUrl: IMAGES.village,
      },
      {
        id: 'kk-juda',
        name: 'Juda Ka Talab',
        kind: 'campsite',
        location: 'Govind Wildlife Sanctuary, UK',
        lat: 31.0528,
        lng: 78.1656,
        gpsVerified: true,
        elevationM: 2775,
        distanceFromPrevKm: 4.5,
        durationFromPrev: '4–5 hrs (approx.)',
        description:
          'High-altitude woodland pond surrounded by tall pine and oak trees; often partially frozen in mid-winter.',
        facilities: ['Designated forest campsite', 'Seasonal trail stalls (confirm locally)'],
        accommodation: 'Tented camping.',
      },
      {
        id: 'kk-base',
        name: 'Kedarkantha Base Camp',
        kind: 'campsite',
        location: 'Govind Wildlife Sanctuary, UK',
        lat: 31.0365,
        lng: 78.1678,
        gpsVerified: true,
        elevationM: 3425,
        distanceFromPrevKm: 3.5,
        durationFromPrev: '2.5–3 hrs (approx.)',
        description:
          'Open snow/meadow clearing above treeline with clear amphitheatre views of Bandarpoonch, Swargarohini, and Kala Nag.',
        facilities: ['Designated camping clearing'],
        accommodation: 'Tented camping.',
      },
      {
        id: 'kk-summit',
        name: 'Kedarkantha Summit',
        kind: 'destination',
        location: 'Uttarkashi District, Uttarakhand',
        lat: 31.0226,
        lng: 78.172,
        gpsVerified: true,
        elevationM: 3810,
        distanceFromPrevKm: 3.0,
        durationFromPrev: '3–4 hrs pre-dawn (approx.)',
        description:
          'Conical 3,810 m peak crowned by a small stone shrine, offering broad 360-degree sunrise vistas across the Garhwal & Kinnaur Himalaya.',
        facilities: ['Small stone shrine & summit cairn (no shelter)'],
        photoUrl: IMAGES.kedarkantha,
      },
      {
        id: 'kk-hargaon',
        name: 'Hargaon Camp',
        kind: 'campsite',
        location: 'Govind Wildlife Sanctuary, UK',
        lat: 31.0448,
        lng: 78.1795,
        gpsVerified: true,
        elevationM: 2713,
        distanceFromPrevKm: 5.0,
        durationFromPrev: '3–3.5 hrs descent (approx.)',
        description:
          'Sheltered pine-rimmed forest clearing on the eastern return leg descending back toward Sankri.',
        facilities: ['Designated camping area'],
        accommodation: 'Tented camping.',
      },
      {
        id: 'kk-sankri-end',
        name: 'Sankri (Return)',
        kind: 'emergency',
        location: 'Uttarkashi District, Uttarakhand',
        lat: 31.0748,
        lng: 78.1833,
        gpsVerified: true,
        elevationM: 1950,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '2.5–3 hrs descent (approx.)',
        description: 'Loop completion back at Sankri roadhead with transport links toward Purola and Dehradun.',
        facilities: ['Roadhead', 'Shops & local medical store'],
        accommodation: 'Homestays and guesthouses.',
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Juda Ka Talab', kind: 'lake', lat: 31.0528, lng: 78.1656, elevationM: 2775 },
      { name: 'Swargarohini / Har Ki Dun Valley (NE)', kind: 'valley', lat: 31.072, lng: 78.208 },
      { name: 'Tons / Supin Valley', kind: 'valley', lat: 31.078, lng: 78.152 },
    ],
  },

  valley: {
    routeId: 'valley-of-flowers-govindghat-uk',
    destinationId: 'valley',
    name: 'Valley of Flowers Trek',
    region: 'Nanda Devi Biosphere Reserve, Chamoli',
    state: 'Uttarakhand',
    overview:
      'UNESCO World Heritage alpine valley trek ascending along the Laxman Ganga from Pulna (above Govindghat) to base village Ghangaria, followed by a day hike along the Pushpawati stream into the protected glacial meadow.',
    routeType: 'Out-and-Back',
    difficulty: 'Moderate',
    difficultyRationale:
      'Well-paved mule/pedestrian path from Pulna to Ghangaria (~9–10 km steady uphill gaining ~950 m), followed by a narrower mountain trail inside the national park with strict daylight return rules.',
    typicalDuration: '4–6 Days (including optional Hemkund Sahib day)',
    documentedDistanceKm: 34,
    distanceNote: 'Approx. 17 km one-way (~34 km round-trip) Govindghat → Pulna → Ghangaria → Valley of Flowers meadow (Govindghat–Pulna ~4 km is commonly covered by local taxi).',
    startingElevationM: 1828,
    maxElevationM: 3658,
    minElevationM: 1828,
    elevationSourceNote: 'Approximate elevations from published Uttarakhand Forest Dept & SRTM reference data.',
    verificationLevel: 'reference_waypoints',
    trailStatus: 'advisory_required',
    statusNote: 'National Park typically opens 1 June to 31 October only. Day-entry permit required at Ghangaria; overnight stay inside the Valley is strictly prohibited.',
    published: true,
    dataSource: 'OpenStreetMap contributors, SRTM & Nanda Devi Biosphere Reserve reference waypoints',
    lastVerifiedDate: '2026-12-12',
    seasonalAccessibility: 'June–October (peak alpine wildflower bloom typically mid-July to mid-August). Closed in winter.',
    majorAscents: [
      'Pulna (2,100 m) to Ghangaria (3,049 m): Steady ~950 m climb on paved stone trail (steepest final 3 km).',
      'Ghangaria (3,049 m) to Valley meadow (3,500–3,658 m): Forest switchbacks above Pushpawati gorge.',
    ],
    difficultTerrain: [
      'Wet cobbled flagstones shared with pilgrim mules between Pulna and Ghangaria.',
      'Occasional rain-triggered rockfall or muddy stream crossings along the Pushpawati corridor.',
    ],
    weatherConsiderations: [
      'Peak flower season coincides with the Garhwal monsoon — carry full waterproof rain gear and pack covers.',
      'Check Joshimath–Govindghat NH-7 landslide advisories before travel.',
    ],
    safetyWarnings: [
      'Visitors must enter the park gate in the morning and exit back to Ghangaria before the Forest Dept afternoon cutoff (typically ~5 PM).',
      'No shops, shelters, or camping exist inside the Valley of Flowers — carry lunch, rainwear, and drinking water.',
      'Stay strictly on the marked footpath; do not pluck flowers or litter inside the UNESCO reserve.',
    ],
    exitPoints: [
      'Ghangaria — Base village with lodges, basic seasonal medical dispensary, and helipad (weather permitting).',
      'Govindghat — Highway roadhead on NH-7 near Joshimath.',
    ],
    checkpoints: [
      {
        id: 'vf-govindghat',
        name: 'Govindghat',
        kind: 'start',
        location: 'Chamoli District, Uttarakhand (NH-7)',
        lat: 30.6194,
        lng: 79.5618,
        gpsVerified: true,
        elevationM: 1828,
        distanceFromPrevKm: 0,
        durationFromPrev: 'Start',
        description:
          'Confluence of the Alaknanda and Laxman Ganga rivers on the Badrinath highway. Shared taxis run ~4 km up to Pulna.',
        facilities: ['Gurudwara & dhabas', 'Shared taxis to Pulna', 'Parking & ATM (seasonal)'],
        accommodation: 'Hotels, lodges, and gurudwara stay.',
      },
      {
        id: 'vf-pulna',
        name: 'Pulna Village',
        kind: 'village',
        location: 'Bhyundar Valley, Chamoli, UK',
        lat: 30.6316,
        lng: 79.5665,
        gpsVerified: true,
        elevationM: 2100,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '15 min local taxi / 1.5 hrs walk',
        description: 'Motorable drop-off village where the pedestrian stone trail toward Ghangaria starts.',
        facilities: ['Taxi stand', 'Tea stalls & shops', 'Raincoat/pole vendors'],
      },
      {
        id: 'vf-bhyundar',
        name: 'Bhyundar Village',
        kind: 'village',
        location: 'Bhyundar Valley, Chamoli, UK',
        lat: 30.6745,
        lng: 79.5835,
        gpsVerified: true,
        elevationM: 2440,
        distanceFromPrevKm: 5.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description: 'Valley settlement situated along the roaring Laxman Ganga roughly halfway to Ghangaria.',
        facilities: ['Seasonal eateries', 'Restrooms', 'Drinking water'],
        accommodation: 'Basic seasonal lodges.',
      },
      {
        id: 'vf-ghangaria',
        name: 'Ghangaria (Govind Dham)',
        kind: 'emergency',
        location: 'Chamoli District, Uttarakhand',
        lat: 30.7011,
        lng: 79.5936,
        gpsVerified: true,
        elevationM: 3049,
        distanceFromPrevKm: 4.0,
        durationFromPrev: '2–2.5 hrs (approx.)',
        description:
          'Last human habitation and overnight base for both Valley of Flowers and Hemkund Sahib. Seasonal health aid and helipad operate here.',
        facilities: ['Lodges & restaurants', 'Seasonal medical dispensary', 'Helipad (weather dependent)', 'Forest info center'],
        accommodation: 'GMVN tourist rest house, private hotels, and gurudwara.',
      },
      {
        id: 'vf-gate',
        name: 'Valley of Flowers Entry Gate',
        kind: 'landmark',
        location: 'Valley of Flowers National Park, UK',
        lat: 30.7069,
        lng: 79.5914,
        gpsVerified: true,
        elevationM: 3180,
        distanceFromPrevKm: 0.8,
        durationFromPrev: '25–35 min (approx.)',
        description:
          'Forest Department ticket & plastic-check gate located just off the left fork north of Ghangaria (right fork climbs to Hemkund Sahib).',
        facilities: ['Permit ticket counter', 'Entry/exit logbook'],
      },
      {
        id: 'vf-meadow',
        name: 'Pushpawati Meadow',
        kind: 'viewpoint',
        location: 'Valley of Flowers National Park, UK',
        lat: 30.728,
        lng: 79.6053,
        gpsVerified: true,
        elevationM: 3500,
        distanceFromPrevKm: 2.4,
        durationFromPrev: '1.5–2 hrs (approx.)',
        description:
          'Main alpine basin bursting with hundreds of documented high-altitude Himalayan flora species bordered by waterfalls and snow-dusted walls.',
        facilities: ['Marked footpath only (no shops or overnight stay)'],
        photoUrl: IMAGES.valley,
      },
      {
        id: 'vf-grave',
        name: 'Joan Margaret Legge Memorial',
        kind: 'destination',
        location: 'Valley of Flowers National Park, UK',
        lat: 30.7335,
        lng: 79.6122,
        gpsVerified: true,
        elevationM: 3658,
        distanceFromPrevKm: 1.0,
        durationFromPrev: '30–40 min (approx.)',
        description:
          'Stone memorial to Royal Botanic Gardens Kew botanist Joan Margaret Legge (1939); common scenic turnaround point inside the central meadow.',
        facilities: ['Historic stone memorial (no shelter)'],
      },
    ],
    trackPoints: [],
    surroundingFeatures: [
      { name: 'Hemkund Sahib Trail Fork (E)', kind: 'ridge', lat: 30.701, lng: 79.618 },
      { name: 'Upper Pushpawati Valley', kind: 'valley', lat: 30.742, lng: 79.622 },
      {
        name: 'Pushpawati / Laxman Ganga (approx.)',
        kind: 'river',
        lat: 30.68,
        lng: 79.588,
        path: [
          [30.741, 79.622],
          [30.726, 79.605],
          [30.702, 79.591],
          [30.674, 79.584],
          [30.631, 79.566],
          [30.618, 79.562],
        ],
      },
    ],
  },
};
