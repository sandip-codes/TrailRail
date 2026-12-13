import { jsPDF } from 'jspdf';
import {
  ALL_CHECKPOINT_KINDS,
  CHECKPOINT_KIND_META,
} from '../components/maps/checkpointMeta';
import {
  ROUTE_SAFETY_DISCLAIMER,
  computeRouteStats,
  getActivePolylinePoints,
  getVerificationMeta,
  haversineKm,
  type CheckpointKind,
  type TrackPoint,
  type TrailCheckpoint,
  type TrailMapRecord,
} from '../data/trailMapsData';

export const MAP_SVG_WIDTH = 1200;
export const MAP_SVG_HEIGHT = 750;

export interface MapProjection {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  cosLat: number;
  kmPerPx: number;
  project: (lat: number, lng: number) => { x: number; y: number };
  unproject: (x: number, y: number) => { lat: number; lng: number };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'trail-map'
  );
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current.length > maxChars ? `${current.slice(0, maxChars - 1)}…` : current);
  }
  return lines;
}

export function createMapProjection(
  map: TrailMapRecord,
  width = MAP_SVG_WIDTH,
  height = MAP_SVG_HEIGHT,
  includePrintChrome = true,
): MapProjection {
  const padLeft = includePrintChrome ? 92 : 68;
  const padRight = includePrintChrome ? 96 : 68;
  const padTop = includePrintChrome ? 148 : 96;
  const padBottom = includePrintChrome ? 128 : 88;

  const lats: number[] = [];
  const lngs: number[] = [];

  for (const cp of map.checkpoints) {
    if (Number.isFinite(cp.lat) && Number.isFinite(cp.lng)) {
      lats.push(cp.lat);
      lngs.push(cp.lng);
    }
  }
  for (const pt of map.trackPoints) {
    if (Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
      lats.push(pt.lat);
      lngs.push(pt.lng);
    }
  }
  for (const feat of map.surroundingFeatures) {
    if (Number.isFinite(feat.lat) && Number.isFinite(feat.lng)) {
      lats.push(feat.lat);
      lngs.push(feat.lng);
    }
    if (feat.path) {
      for (const [flat, flng] of feat.path) {
        if (Number.isFinite(flat) && Number.isFinite(flng)) {
          lats.push(flat);
          lngs.push(flng);
        }
      }
    }
  }

  const rawMinLat = lats.length > 0 ? Math.min(...lats) : 27.0;
  const rawMaxLat = lats.length > 0 ? Math.max(...lats) : 27.1;
  const rawMinLng = lngs.length > 0 ? Math.min(...lngs) : 88.0;
  const rawMaxLng = lngs.length > 0 ? Math.max(...lngs) : 88.1;

  const centerLat = (rawMinLat + rawMaxLat) / 2;
  const centerLng = (rawMinLng + rawMaxLng) / 2;
  const cosLat = Math.max(0.25, Math.cos((centerLat * Math.PI) / 180));

  const spanLat = Math.max(0.018, (rawMaxLat - rawMinLat) * 1.28);
  const spanLng = Math.max(0.018 / cosLat, (rawMaxLng - rawMinLng) * 1.28);

  const innerW = Math.max(120, width - padLeft - padRight);
  const innerH = Math.max(120, height - padTop - padBottom);

  const scaleX = innerW / (spanLng * cosLat);
  const scaleY = innerH / spanLat;
  const scale = Math.min(scaleX, scaleY);

  const usedLngSpan = innerW / (scale * cosLat);
  const usedLatSpan = innerH / scale;

  const minLat = centerLat - usedLatSpan / 2;
  const maxLat = centerLat + usedLatSpan / 2;
  const minLng = centerLng - usedLngSpan / 2;
  const maxLng = centerLng + usedLngSpan / 2;

  const kmAcrossInner = haversineKm(centerLat, minLng, centerLat, maxLng);
  const kmPerPx = kmAcrossInner / innerW;

  const project = (lat: number, lng: number) => ({
    x: padLeft + ((lng - minLng) * cosLat) * scale,
    y: padTop + (maxLat - lat) * scale,
  });

  const unproject = (x: number, y: number) => ({
    lat: maxLat - (y - padTop) / scale,
    lng: minLng + (x - padLeft) / (scale * cosLat),
  });

  return {
    width,
    height,
    padLeft,
    padRight,
    padTop,
    padBottom,
    minLat,
    maxLat,
    minLng,
    maxLng,
    cosLat,
    kmPerPx,
    project,
    unproject,
  };
}

function chooseNiceScaleKm(kmPerPx: number, maxBarPx = 155): { km: number; px: number; label: string } {
  const candidates = [0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 50];
  let best = candidates[0];
  for (const c of candidates) {
    if (c / kmPerPx <= maxBarPx) {
      best = c;
    }
  }
  const px = Math.max(36, Math.round(best / kmPerPx));
  return {
    km: best,
    px,
    label: best < 1 ? `${Math.round(best * 1000)} m` : `${best} km`,
  };
}

function pineTreeSvg(x: number, y: number, scale: number, fill: string): string {
  const h = 11 * scale;
  const w = 5.5 * scale;
  return `<path d="M${x.toFixed(1)} ${(y - h).toFixed(1)} L${(x - w).toFixed(1)} ${(y - h * 0.35).toFixed(1)} L${(x - w * 0.48).toFixed(1)} ${(y - h * 0.35).toFixed(1)} L${(x - w * 1.15).toFixed(1)} ${y.toFixed(1)} L${(x + w * 1.15).toFixed(1)} ${y.toFixed(1)} L${(x + w * 0.48).toFixed(1)} ${(y - h * 0.35).toFixed(1)} L${(x + w).toFixed(1)} ${(y - h * 0.35).toFixed(1)} Z" fill="${fill}" />`;
}

function peakSymbolSvg(x: number, y: number, stroke: string, lightFill: string, darkFill: string): string {
  return `
    <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <polygon points="0,-16 -17,8 0,3" fill="${lightFill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" />
      <polygon points="0,-16 17,8 0,3" fill="${darkFill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" />
      <polygon points="0,-16 -5.5,-8.2 0,-9.8 5.2,-8.6" fill="#FAF7F0" opacity="0.92" />
    </g>
  `;
}

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

function pickLabelPlacement(
  px: number,
  py: number,
  textWidth: number,
  textHeight: number,
  placed: LabelBox[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): { tx: number; ty: number; anchor: 'start' | 'end' | 'middle'; box: LabelBox } {
  const candidates: Array<{ dx: number; dy: number; anchor: 'start' | 'end' | 'middle' }> = [
    { dx: 18, dy: -6, anchor: 'start' },
    { dx: -18, dy: -6, anchor: 'end' },
    { dx: 18, dy: 16, anchor: 'start' },
    { dx: -18, dy: 16, anchor: 'end' },
    { dx: 0, dy: -22, anchor: 'middle' },
    { dx: 0, dy: 28, anchor: 'middle' },
    { dx: 26, dy: -22, anchor: 'start' },
    { dx: -26, dy: -22, anchor: 'end' },
  ];

  for (const c of candidates) {
    const tx = px + c.dx;
    const ty = py + c.dy;
    const bx =
      c.anchor === 'start' ? tx : c.anchor === 'end' ? tx - textWidth : tx - textWidth / 2;
    const by = ty - textHeight * 0.78;
    const box: LabelBox = { x: bx - 4, y: by - 3, w: textWidth + 8, h: textHeight + 6 };
    if (box.x < bounds.minX || box.x + box.w > bounds.maxX || box.y < bounds.minY || box.y + box.h > bounds.maxY) {
      continue;
    }
    if (!placed.some((existing) => boxesOverlap(existing, box))) {
      return { tx, ty, anchor: c.anchor, box };
    }
  }

  const fallbackX = Math.min(bounds.maxX - textWidth - 4, Math.max(bounds.minX + 4, px + 18));
  const fallbackY = Math.min(bounds.maxY - 6, Math.max(bounds.minY + textHeight, py - 8));
  return {
    tx: fallbackX,
    ty: fallbackY,
    anchor: 'start',
    box: { x: fallbackX - 4, y: fallbackY - textHeight, w: textWidth + 8, h: textHeight + 6 },
  };
}

export function renderIllustratedMapSvgMarkup(
  map: TrailMapRecord,
  options?: {
    theme?: 'print' | 'light' | 'dark';
    width?: number;
    height?: number;
    includeMarkers?: boolean;
    visibleKinds?: Set<CheckpointKind>;
    includePrintChrome?: boolean;
  },
): string {
  const theme = options?.theme ?? 'print';
  const width = options?.width ?? MAP_SVG_WIDTH;
  const height = options?.height ?? MAP_SVG_HEIGHT;
  const includeMarkers = options?.includeMarkers ?? true;
  const includePrintChrome = options?.includePrintChrome ?? true;
  const stats = computeRouteStats(map);
  const proj = createMapProjection(map, width, height, includePrintChrome);

  const palette =
    theme === 'dark'
      ? {
          bg: '#17201B',
          innerBg: '#1C2721',
          bandLow: '#223329',
          bandMid: '#2D3A2D',
          bandHigh: '#3D3529',
          bandAlpine: '#4D4336',
          contour: '#82A08D',
          contourOpacity: 0.16,
          grid: '#8FA898',
          gridOpacity: 0.11,
          forest: '#2E543D',
          river: '#5C9BB0',
          riverHalo: '#182A30',
          trailCasing: '#141B17',
          trailStroke: '#D4A06A',
          trailSecondary: '#82C49E',
          ink: '#F3EDE2',
          inkMuted: '#C7BBA7',
          labelHalo: '#17201B',
          frame: '#5A4A3A',
          cardBg: '#18211C',
          cardBorder: '#473B2E',
          peakLight: '#C5B9A7',
          peakDark: '#6E5B48',
          pillBg: '#272018',
          pillStroke: '#66523E',
          valleyText: '#A8B8AC',
        }
      : {
          bg: '#EDE4D3',
          innerBg: '#F6F0E3',
          bandLow: '#DFEAD9',
          bandMid: '#E6E2CE',
          bandHigh: '#E4D6BE',
          bandAlpine: '#DAC8AC',
          contour: '#7D684E',
          contourOpacity: 0.2,
          grid: '#7A6855',
          gridOpacity: 0.14,
          forest: '#5A7D5E',
          river: '#4A89A2',
          riverHalo: '#D4E6EC',
          trailCasing: '#FDFBF6',
          trailStroke: '#A04622',
          trailSecondary: '#244B36',
          ink: '#281F17',
          inkMuted: '#5C4A38',
          labelHalo: '#F6F0E3',
          frame: '#4E3B2B',
          cardBg: '#FAF6ED',
          cardBorder: '#C7B69B',
          peakLight: '#D8CEBE',
          peakDark: '#7C6550',
          pillBg: '#FAF6ED',
          pillStroke: '#B8A284',
          valleyText: '#5F6E5D',
        };

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(map.name)} illustrated topographic trail map">`,
  );

  // Subtle paper vignette / elevation gradients
  parts.push(`
    <defs>
      <radialGradient id="mapVignette" cx="50%" cy="50%" r="72%">
        <stop offset="68%" stop-color="${palette.innerBg}" stop-opacity="0" />
        <stop offset="100%" stop-color="${palette.frame}" stop-opacity="${theme === 'dark' ? '0.28' : '0.14'}" />
      </radialGradient>
      <linearGradient id="topoBackdrop" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${palette.bandLow}" />
        <stop offset="52%" stop-color="${palette.innerBg}" />
        <stop offset="100%" stop-color="${palette.bandMid}" />
      </linearGradient>
      <filter id="softShadow" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#1A140E" flood-opacity="0.2" />
      </filter>
      <clipPath id="mapFrameClip">
        <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="8" />
      </clipPath>
    </defs>
  `);

  // Outer parchment
  parts.push(`<rect width="${width}" height="${height}" fill="${palette.bg}" />`);
  parts.push(`<g clip-path="url(#mapFrameClip)">`);
  parts.push(`<rect x="20" y="20" width="${width - 40}" height="${height - 40}" fill="url(#topoBackdrop)" />`);

  // Data-anchored topographic terrain elevation halos around real checkpoints & peaks
  const anchors = [
    ...map.checkpoints
      .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng))
      .map((c) => ({ lat: c.lat, lng: c.lng, ele: c.elevationM ?? 2500 })),
    ...map.surroundingFeatures
      .filter((f) => f.kind === 'peak' || f.kind === 'ridge')
      .map((f) => ({ lat: f.lat, lng: f.lng, ele: f.elevationM ?? 3800 })),
  ];
  const minEle = stats.minElevationM ?? 1800;
  const maxEle = Math.max(minEle + 400, stats.maxElevationM ?? 4000);

  // Soft elevation tint ellipses
  for (const a of anchors) {
    const p = proj.project(a.lat, a.lng);
    const norm = Math.max(0, Math.min(1, (a.ele - minEle) / (maxEle - minEle)));
    const fill =
      norm > 0.72
        ? palette.bandAlpine
        : norm > 0.45
          ? palette.bandHigh
          : norm > 0.22
            ? palette.bandMid
            : palette.bandLow;
    const rx = 115 + norm * 95;
    const ry = 82 + norm * 65;
    parts.push(
      `<ellipse cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${fill}" opacity="${(0.36 + norm * 0.24).toFixed(2)}" />`,
    );
  }

  // Flowing topographic contour rings around real elevation anchors
  for (let i = 0; i < anchors.length; i += 1) {
    const a = anchors[i];
    const p = proj.project(a.lat, a.lng);
    const norm = Math.max(0, Math.min(1, (a.ele - minEle) / (maxEle - minEle)));
    const ringCount = 3 + Math.round(norm * 3);
    const rot = ((i * 29) % 50) - 25;
    for (let r = 1; r <= ringCount; r += 1) {
      const rx = 28 + r * (28 + (i % 3) * 6);
      const ry = 20 + r * (20 + ((i + 1) % 3) * 5);
      const sw = r % 3 === 0 ? 1.15 : 0.65;
      parts.push(
        `<ellipse cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot} ${p.x.toFixed(1)} ${p.y.toFixed(1)})" fill="none" stroke="${palette.contour}" stroke-width="${sw}" opacity="${(palette.contourOpacity * (1.15 - r / (ringCount + 2))).toFixed(2)}" />`,
      );
    }
  }

  // Subtle decorative pine stipple clusters near lower-elevation real checkpoints (< 3350m)
  parts.push(`<g opacity="${theme === 'dark' ? '0.45' : '0.32'}">`);
  map.checkpoints.forEach((cp, idx) => {
    if ((cp.elevationM ?? 2500) > 3350) return;
    const p = proj.project(cp.lat, cp.lng);
    const offsets = [
      [-62, 26, 0.95],
      [-51, 32, 0.78],
      [-70, 35, 0.72],
      [54, 30, 0.9],
      [66, 36, 0.72],
      [44, -36, 0.8],
      [55, -31, 0.68],
      [-48, -32, 0.76],
    ];
    offsets.forEach(([ox, oy, sc], j) => {
      if ((idx + j) % 2 !== 0) return;
      parts.push(pineTreeSvg(p.x + ox, p.y + oy, sc, palette.forest));
    });
  });
  parts.push(`</g>`);

  // Lat/Lng graticule grid lines & subtle coordinate ticks
  const gridCols = 5;
  const gridRows = 4;
  for (let c = 1; c < gridCols; c += 1) {
    const lng = proj.minLng + ((proj.maxLng - proj.minLng) * c) / gridCols;
    const { x } = proj.project((proj.minLat + proj.maxLat) / 2, lng);
    parts.push(
      `<line x1="${x.toFixed(1)}" y1="20" x2="${x.toFixed(1)}" y2="${height - 20}" stroke="${palette.grid}" stroke-width="0.7" stroke-dasharray="3 5" opacity="${palette.gridOpacity}" />`,
    );
    parts.push(
      `<text x="${x.toFixed(1)}" y="34" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="9.5" fill="${palette.inkMuted}" opacity="0.78">${lng.toFixed(3)}°E</text>`,
    );
  }
  for (let r = 1; r < gridRows; r += 1) {
    const lat = proj.minLat + ((proj.maxLat - proj.minLat) * r) / gridRows;
    const { y } = proj.project(lat, (proj.minLng + proj.maxLng) / 2);
    parts.push(
      `<line x1="20" y1="${y.toFixed(1)}" x2="${width - 20}" y2="${y.toFixed(1)}" stroke="${palette.grid}" stroke-width="0.7" stroke-dasharray="3 5" opacity="${palette.gridOpacity}" />`,
    );
    parts.push(
      `<text x="${width - 26}" y="${(y - 4).toFixed(1)}" text-anchor="end" font-family="DM Sans, sans-serif" font-size="9.5" fill="${palette.inkMuted}" opacity="0.78">${lat.toFixed(3)}°N</text>`,
    );
  }

  // Real surrounding rivers, lakes, valleys, ridges, and peaks
  for (const feat of map.surroundingFeatures) {
    if (feat.kind === 'river' && feat.path && feat.path.length >= 2) {
      const pts = feat.path.map(([lat, lng]) => proj.project(lat, lng));
      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i += 1) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = (prev.x + curr.x) / 2;
        const my = (prev.y + curr.y) / 2;
        d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
      }
      const last = pts[pts.length - 1];
      d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
      parts.push(
        `<path d="${d}" fill="none" stroke="${palette.riverHalo}" stroke-width="9" stroke-linecap="round" opacity="0.7" />`,
      );
      parts.push(
        `<path d="${d}" fill="none" stroke="${palette.river}" stroke-width="3" stroke-linecap="round" opacity="0.88" />`,
      );
      const mid = pts[Math.floor(pts.length / 2)];
      parts.push(
        `<text x="${(mid.x + 10).toFixed(1)}" y="${(mid.y + 14).toFixed(1)}" font-family="DM Sans, sans-serif" font-style="italic" font-size="11" fill="${palette.river}" stroke="${palette.labelHalo}" stroke-width="3" paint-order="stroke">${escapeXml(feat.name)}</text>`,
      );
    } else if (feat.kind === 'lake') {
      const p = proj.project(feat.lat, feat.lng);
      parts.push(
        `<ellipse cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" rx="18" ry="11" fill="${palette.river}" opacity="0.52" stroke="${palette.river}" stroke-width="1.5" />`,
      );
    } else if (feat.kind === 'peak') {
      const p = proj.project(feat.lat, feat.lng);
      parts.push(peakSymbolSvg(p.x, p.y, palette.frame, palette.peakLight, palette.peakDark));
      parts.push(
        `<text x="${p.x.toFixed(1)}" y="${(p.y + 22).toFixed(1)}" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="600" font-size="11.5" fill="${palette.ink}" stroke="${palette.labelHalo}" stroke-width="3.5" paint-order="stroke">${escapeXml(feat.name)}${feat.elevationM ? ` (${feat.elevationM.toLocaleString('en-IN')} m)` : ''}</text>`,
      );
    } else if (feat.kind === 'valley' || feat.kind === 'ridge') {
      const p = proj.project(feat.lat, feat.lng);
      parts.push(
        `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="500" font-size="11.5" letter-spacing="2.2" fill="${palette.valleyText}" opacity="0.78" stroke="${palette.labelHalo}" stroke-width="3" paint-order="stroke">${escapeXml(feat.name.toUpperCase())}</text>`,
      );
    }
  }

  // Trekking trail route corridor
  const polyPoints = getActivePolylinePoints(map);
  if (polyPoints.length >= 2) {
    const projected = polyPoints.map((pt) => proj.project(pt.lat, pt.lng));
    const pathD = projected
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const isReferenceCorridor = map.verificationLevel !== 'verified_gpx';
    parts.push(
      `<path d="${pathD}" fill="none" stroke="${palette.trailCasing}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.92" />`,
    );
    parts.push(
      `<path d="${pathD}" fill="none" stroke="${palette.trailSecondary}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.32" />`,
    );
    parts.push(
      `<path d="${pathD}" fill="none" stroke="${palette.trailStroke}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"${isReferenceCorridor ? ' stroke-dasharray="10 7"' : ''} />`,
    );
  }

  // Mid-leg distance callout chips between consecutive checkpoints
  const visibleCheckpoints = map.checkpoints.filter(
    (cp) => !options?.visibleKinds || options.visibleKinds.has(cp.kind),
  );
  const placedBoxes: LabelBox[] = [];
  if (includePrintChrome) {
    // Reserve cartouche, compass, scale & legend rectangles from label collisions
    placedBoxes.push(
      { x: 24, y: 24, w: 390, h: 120 },
      { x: width - 128, y: 24, w: 104, h: 104 },
      { x: 24, y: height - 118, w: width - 48, h: 98 },
    );
  }

  for (let i = 1; i < map.checkpoints.length; i += 1) {
    const a = map.checkpoints[i - 1];
    const b = map.checkpoints[i];
    if (typeof b.distanceFromPrevKm !== 'number' || b.distanceFromPrevKm <= 0) continue;
    const pa = proj.project(a.lat, a.lng);
    const pb = proj.project(b.lat, b.lng);
    const segPx = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    if (segPx < 64) continue;
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2;
    const txt = `~${b.distanceFromPrevKm} km`;
    const pw = txt.length * 6.2 + 12;
    const box: LabelBox = { x: mx - pw / 2, y: my - 10, w: pw, h: 18 };
    if (placedBoxes.some((ex) => boxesOverlap(ex, box))) continue;
    placedBoxes.push(box);
    parts.push(
      `<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h}" rx="4" fill="${palette.pillBg}" stroke="${palette.pillStroke}" stroke-width="0.9" opacity="0.95" />`,
    );
    parts.push(
      `<text x="${mx.toFixed(1)}" y="${(my + 2.5).toFixed(1)}" text-anchor="middle" font-family="DM Sans, sans-serif" font-weight="600" font-size="9.5" fill="${palette.inkMuted}">${escapeXml(txt)}</text>`,
    );
  }

  // Reserve marker discs before placing checkpoint names
  for (const cp of visibleCheckpoints) {
    const p = proj.project(cp.lat, cp.lng);
    placedBoxes.push({ x: p.x - 14, y: p.y - 14, w: 28, h: 28 });
  }

  // Checkpoint labels (always crisp in SVG, even when interactive React buttons render pins above)
  const labelBounds = {
    minX: 34,
    maxX: width - 34,
    minY: includePrintChrome ? 46 : 34,
    maxY: includePrintChrome ? height - 122 : height - 34,
  };

  for (const cp of visibleCheckpoints) {
    const p = proj.project(cp.lat, cp.lng);
    const eleStr = typeof cp.elevationM === 'number' ? `${cp.elevationM.toLocaleString('en-IN')} m` : '';
    const estWidth = Math.max(cp.name.length * 7.2, eleStr.length * 6.1) + 6;
    const estHeight = eleStr ? 28 : 16;
    const placement = pickLabelPlacement(p.x, p.y, estWidth, estHeight, placedBoxes, labelBounds);
    placedBoxes.push(placement.box);

    parts.push(
      `<text x="${placement.tx.toFixed(1)}" y="${placement.ty.toFixed(1)}" text-anchor="${placement.anchor}" font-family="Outfit, sans-serif" font-weight="600" font-size="12.5" fill="${palette.ink}" stroke="${palette.labelHalo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${escapeXml(cp.name)}</text>`,
    );
    if (eleStr) {
      parts.push(
        `<text x="${placement.tx.toFixed(1)}" y="${(placement.ty + 13).toFixed(1)}" text-anchor="${placement.anchor}" font-family="DM Sans, sans-serif" font-weight="500" font-size="10.5" fill="${palette.inkMuted}" stroke="${palette.labelHalo}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${escapeXml(eleStr)}</text>`,
      );
    }

    if (includeMarkers) {
      const meta = CHECKPOINT_KIND_META[cp.kind];
      const radius = cp.kind === 'start' || cp.kind === 'destination' ? 13 : 10.5;
      parts.push(`
        <g transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})" filter="url(#softShadow)">
          <circle r="${radius}" fill="${meta.color}" stroke="#FAF7F0" stroke-width="2.2" />
          ${meta.svgSymbol}
        </g>
      `);
    }
  }

  // Soft parchment edge vignette
  parts.push(`<rect x="20" y="20" width="${width - 40}" height="${height - 40}" fill="url(#mapVignette)" />`);

  if (includePrintChrome) {
    // Top-left Guidebook Title Cartouche
    const verMeta = getVerificationMeta(map.verificationLevel);
    const overviewLines = wrapText(map.overview, 54, 2);
    parts.push(`
      <g filter="url(#softShadow)">
        <rect x="34" y="34" width="372" height="104" rx="8" fill="${palette.cardBg}" fill-opacity="0.95" stroke="${palette.cardBorder}" stroke-width="1.2" />
        <text x="50" y="54" font-family="DM Sans, sans-serif" font-weight="700" font-size="9.5" letter-spacing="1.6" fill="${palette.trailSecondary}">TRAILRAIL TOPOGRAPHIC GUIDE</text>
        <text x="50" y="77" font-family="Outfit, sans-serif" font-weight="700" font-size="20" fill="${palette.ink}">${escapeXml(map.name)}</text>
        <text x="50" y="94" font-family="DM Sans, sans-serif" font-weight="500" font-size="11.5" fill="${palette.inkMuted}">${escapeXml(`${map.region} • ${map.state}`)}</text>
        ${overviewLines
          .map(
            (line, i) =>
              `<text x="50" y="${111 + i * 13}" font-family="DM Sans, sans-serif" font-size="9.8" fill="${palette.inkMuted}">${escapeXml(line)}</text>`,
          )
          .join('')}
      </g>
    `);

    // Top-right Compass Rose (North indicator)
    const cx = width - 74;
    const cy = 76;
    parts.push(`
      <g transform="translate(${cx}, ${cy})" filter="url(#softShadow)">
        <circle r="32" fill="${palette.cardBg}" fill-opacity="0.94" stroke="${palette.cardBorder}" stroke-width="1.2" />
        <circle r="24" fill="none" stroke="${palette.cardBorder}" stroke-width="0.8" stroke-dasharray="2 3" />
        <polygon points="0,-21 -5.5,0 0,-3.5" fill="${palette.trailStroke}" />
        <polygon points="0,-21 5.5,0 0,-3.5" fill="${palette.ink}" />
        <polygon points="0,19 -4.2,0 0,3" fill="${palette.cardBorder}" />
        <polygon points="0,19 4.2,0 0,3" fill="${palette.inkMuted}" opacity="0.6" />
        <text x="0" y="-23.5" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="700" font-size="9" fill="${palette.ink}">N</text>
        <text x="0" y="29" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="600" font-size="7.5" fill="${palette.inkMuted}">S</text>
        <text x="24" y="2.8" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="600" font-size="7.5" fill="${palette.inkMuted}">E</text>
        <text x="-24" y="2.8" text-anchor="middle" font-family="Outfit, sans-serif" font-weight="600" font-size="7.5" fill="${palette.inkMuted}">W</text>
      </g>
    `);

    // Bottom Cartographic Legend + Scale Bar + Attribution Strip
    const barY = height - 108;
    parts.push(`
      <g filter="url(#softShadow)">
        <rect x="34" y="${barY}" width="${width - 68}" height="74" rx="8" fill="${palette.cardBg}" fill-opacity="0.95" stroke="${palette.cardBorder}" stroke-width="1.2" />
      </g>
    `);

    // Scale bar on bottom-left inside legend box
    const scale = chooseNiceScaleKm(proj.kmPerPx, 130);
    const sx = 52;
    const sy = barY + 28;
    parts.push(
      `<text x="${sx}" y="${sy - 9}" font-family="DM Sans, sans-serif" font-weight="700" font-size="9" letter-spacing="0.8" fill="${palette.inkMuted}">MAP SCALE (APPROX.)</text>`,
    );
    parts.push(
      `<rect x="${sx}" y="${sy}" width="${Math.round(scale.px / 2)}" height="6" fill="${palette.ink}" stroke="${palette.ink}" stroke-width="0.8" />`,
    );
    parts.push(
      `<rect x="${sx + Math.round(scale.px / 2)}" y="${sy}" width="${scale.px - Math.round(scale.px / 2)}" height="6" fill="${palette.cardBg}" stroke="${palette.ink}" stroke-width="0.8" />`,
    );
    parts.push(
      `<text x="${sx}" y="${sy + 18}" font-family="DM Sans, sans-serif" font-size="9" fill="${palette.inkMuted}">0</text>`,
    );
    parts.push(
      `<text x="${sx + scale.px}" y="${sy + 18}" text-anchor="end" font-family="DM Sans, sans-serif" font-weight="600" font-size="9" fill="${palette.ink}">${escapeXml(scale.label)}</text>`,
    );

    // Legend entries
    const presentKinds = ALL_CHECKPOINT_KINDS.filter((k) =>
      map.checkpoints.some((cp) => cp.kind === k),
    );
    const legendStartX = sx + Math.max(scale.px + 28, 148);
    parts.push(
      `<text x="${legendStartX}" y="${barY + 19}" font-family="DM Sans, sans-serif" font-weight="700" font-size="9" letter-spacing="0.8" fill="${palette.inkMuted}">LEGEND</text>`,
    );
    // Trail stroke swatch
    const isRef = map.verificationLevel !== 'verified_gpx';
    parts.push(
      `<line x1="${legendStartX}" y1="${barY + 34}" x2="${legendStartX + 24}" y2="${barY + 34}" stroke="${palette.trailStroke}" stroke-width="3.2" stroke-linecap="round"${isRef ? ' stroke-dasharray="6 4"' : ''} />`,
    );
    parts.push(
      `<text x="${legendStartX + 30}" y="${barY + 37.5}" font-family="DM Sans, sans-serif" font-size="10" fill="${palette.ink}">${isRef ? 'Reference Corridor' : 'Verified GPX Track'}</text>`,
    );

    let lx = legendStartX + 148;
    for (const kind of presentKinds.slice(0, 6)) {
      const meta = CHECKPOINT_KIND_META[kind];
      if (lx > width - 140) break;
      parts.push(`
        <g transform="translate(${lx}, ${barY + 34})">
          <circle r="7.5" fill="${meta.color}" stroke="#FAF7F0" stroke-width="1.3" />
          <g transform="scale(0.66)">${meta.svgSymbol}</g>
        </g>
      `);
      parts.push(
        `<text x="${lx + 12}" y="${barY + 37.5}" font-family="DM Sans, sans-serif" font-size="10" fill="${palette.ink}">${escapeXml(meta.shortLabel)}</text>`,
      );
      lx += meta.shortLabel.length * 5.6 + 30;
    }

    // Data source + verification date footer inside bottom bar
    const statsLabel = [
      stats.totalDistanceKm !== null
        ? `Trail: ${stats.isApproximateDistance ? '~' : ''}${stats.totalDistanceKm} km`
        : null,
      stats.maxElevationM !== null
        ? `Max: ${stats.maxElevationM.toLocaleString('en-IN')} m`
        : null,
      verMeta.shortLabel,
      `Verified: ${map.lastVerifiedDate}`,
    ]
      .filter(Boolean)
      .join('  |  ');

    parts.push(
      `<line x1="50" y1="${barY + 51}" x2="${width - 50}" y2="${barY + 51}" stroke="${palette.cardBorder}" stroke-width="0.8" />`,
    );
    parts.push(
      `<text x="52" y="${barY + 65}" font-family="DM Sans, sans-serif" font-size="8.8" fill="${palette.inkMuted}">Source: ${escapeXml(map.dataSource.slice(0, 88))}</text>`,
    );
    parts.push(
      `<text x="${width - 52}" y="${barY + 65}" text-anchor="end" font-family="DM Sans, sans-serif" font-weight="600" font-size="8.8" fill="${palette.ink}">${escapeXml(statsLabel)}</text>`,
    );
  }

  parts.push(`</g>`);

  // Crisp double outer neatline border
  parts.push(
    `<rect x="14" y="14" width="${width - 28}" height="${height - 28}" rx="10" fill="none" stroke="${palette.frame}" stroke-width="2" />`,
  );
  parts.push(
    `<rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="8" fill="none" stroke="${palette.frame}" stroke-width="0.9" opacity="0.7" />`,
  );

  parts.push(`</svg>`);
  return parts.join('\n');
}

export function renderElevationChartDataUrl(map: TrailMapRecord): string | null {
  const stats = computeRouteStats(map);
  if (!stats.hasElevation || stats.samples.length < 2) return null;

  const w = 1400;
  const h = 380;
  const padL = 82;
  const padR = 40;
  const padT = 36;
  const padB = 72;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FAF6ED';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#CFC1AA';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  const minE = Math.floor((stats.minElevationM ?? 0) / 200) * 200;
  const maxE = Math.ceil((stats.maxElevationM ?? 1000) / 200) * 200;
  const eleSpan = Math.max(200, maxE - minE);
  const maxDist = Math.max(0.1, stats.samples[stats.samples.length - 1].distanceKm);

  const xOf = (km: number) => padL + (km / maxDist) * plotW;
  const yOf = (ele: number) => padT + plotH - ((ele - minE) / eleSpan) * plotH;

  // Gridlines
  ctx.font = '500 18px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 4; i += 1) {
    const val = minE + (eleSpan * i) / 4;
    const y = yOf(val);
    ctx.strokeStyle = '#E0D5C2';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
    ctx.fillStyle = '#5C4735';
    ctx.fillText(`${Math.round(val)} m`, padL - 12, y);
  }

  // Area fill
  const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
  grad.addColorStop(0, 'rgba(36, 75, 54, 0.42)');
  grad.addColorStop(1, 'rgba(182, 138, 92, 0.08)');
  ctx.beginPath();
  ctx.moveTo(xOf(stats.samples[0].distanceKm), padT + plotH);
  for (const s of stats.samples) {
    ctx.lineTo(xOf(s.distanceKm), yOf(s.elevationM));
  }
  ctx.lineTo(xOf(maxDist), padT + plotH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Stroke profile line
  ctx.beginPath();
  stats.samples.forEach((s, idx) => {
    const x = xOf(s.distanceKm);
    const y = yOf(s.elevationM);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#244B36';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Checkpoint markers & labels
  ctx.textAlign = 'center';
  map.checkpoints.forEach((cp, idx) => {
    if (typeof cp.elevationM !== 'number') return;
    const km = stats.checkpointCumulativeKm[cp.id];
    if (typeof km !== 'number') return;
    const x = xOf(Math.min(maxDist, km));
    const y = yOf(cp.elevationM);
    ctx.strokeStyle = 'rgba(125, 104, 78, 0.35)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = CHECKPOINT_KIND_META[cp.kind].color;
    ctx.strokeStyle = '#FAF6ED';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (map.checkpoints.length <= 8 || idx % 2 === 0 || idx === map.checkpoints.length - 1) {
      ctx.fillStyle = '#2A2018';
      ctx.font = '600 15px sans-serif';
      const short = cp.name.length > 14 ? `${cp.name.slice(0, 13)}…` : cp.name;
      ctx.fillText(short, Math.max(padL + 34, Math.min(w - padR - 34, x)), padT + plotH + 26);
      ctx.fillStyle = '#6B5542';
      ctx.font = '400 14px sans-serif';
      ctx.fillText(
        `${km.toFixed(0)} km`,
        Math.max(padL + 34, Math.min(w - padR - 34, x)),
        padT + plotH + 46,
      );
    }
  });

  return canvas.toDataURL('image/png');
}

export async function svgToPngDataUrl(
  svgMarkup: string,
  width = 2400,
  height = 1500,
): Promise<string> {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not rasterize illustrated trail map.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#EDE4D3';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png', 0.96);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildGpxXml(map: TrailMapRecord): string {
  const poly = getActivePolylinePoints(map);
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="TrailRail Trail Maps &amp; Navigation" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <metadata>',
    `    <name>${escapeXml(map.name)}</name>`,
    `    <desc>${escapeXml(`${map.region}, ${map.state}. ${map.distanceNote} Verification: ${getVerificationMeta(map.verificationLevel).label} (${map.lastVerifiedDate}). Source: ${map.dataSource}. ${ROUTE_SAFETY_DISCLAIMER}`)}</desc>`,
    `    <time>${escapeXml(`${map.lastVerifiedDate}T00:00:00Z`)}</time>`,
    '  </metadata>',
  ];

  for (const cp of map.checkpoints) {
    if (!Number.isFinite(cp.lat) || !Number.isFinite(cp.lng)) continue;
    lines.push(`  <wpt lat="${cp.lat.toFixed(6)}" lon="${cp.lng.toFixed(6)}">`);
    if (typeof cp.elevationM === 'number') {
      lines.push(`    <ele>${Math.round(cp.elevationM)}</ele>`);
    }
    lines.push(`    <name>${escapeXml(cp.name)}</name>`);
    lines.push(`    <type>${escapeXml(CHECKPOINT_KIND_META[cp.kind].label)}</type>`);
    const desc = [
      cp.description,
      cp.distanceFromPrevKm ? `Leg: ${cp.distanceFromPrevKm} km.` : '',
      cp.durationFromPrev ? `Duration: ${cp.durationFromPrev}.` : '',
      cp.facilities.length ? `Facilities: ${cp.facilities.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    lines.push(`    <desc>${escapeXml(desc)}</desc>`);
    lines.push('  </wpt>');
  }

  if (poly.length >= 2) {
    lines.push('  <trk>');
    lines.push(`    <name>${escapeXml(map.name)}</name>`);
    lines.push(`    <type>${escapeXml(map.verificationLevel === 'verified_gpx' ? 'hiking' : 'reference-corridor')}</type>`);
    lines.push('    <trkseg>');
    for (const pt of poly) {
      if (typeof pt.ele === 'number') {
        lines.push(
          `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}"><ele>${Math.round(pt.ele)}</ele></trkpt>`,
        );
      } else {
        lines.push(`      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}" />`);
      }
    }
    lines.push('    </trkseg>');
    lines.push('  </trk>');
  }

  lines.push('</gpx>');
  return lines.join('\n');
}

export function buildGeoJson(map: TrailMapRecord): string {
  const poly = getActivePolylinePoints(map);
  const features: unknown[] = [];

  if (poly.length >= 2) {
    features.push({
      type: 'Feature',
      properties: {
        routeId: map.routeId,
        name: map.name,
        region: map.region,
        state: map.state,
        difficulty: map.difficulty,
        verificationLevel: map.verificationLevel,
        lastVerifiedDate: map.lastVerifiedDate,
        dataSource: map.dataSource,
      },
      geometry: {
        type: 'LineString',
        coordinates: poly.map((pt) =>
          typeof pt.ele === 'number'
            ? [Number(pt.lng.toFixed(6)), Number(pt.lat.toFixed(6)), Math.round(pt.ele)]
            : [Number(pt.lng.toFixed(6)), Number(pt.lat.toFixed(6))],
        ),
      },
    });
  }

  for (const cp of map.checkpoints) {
    if (!Number.isFinite(cp.lat) || !Number.isFinite(cp.lng)) continue;
    features.push({
      type: 'Feature',
      properties: {
        id: cp.id,
        name: cp.name,
        kind: cp.kind,
        location: cp.location,
        gpsVerified: cp.gpsVerified,
        elevationM: cp.elevationM ?? null,
        distanceFromPrevKm: cp.distanceFromPrevKm ?? null,
        durationFromPrev: cp.durationFromPrev ?? null,
        facilities: cp.facilities,
        accommodation: cp.accommodation ?? null,
      },
      geometry: {
        type: 'Point',
        coordinates:
          typeof cp.elevationM === 'number'
            ? [Number(cp.lng.toFixed(6)), Number(cp.lat.toFixed(6)), Math.round(cp.elevationM)]
            : [Number(cp.lng.toFixed(6)), Number(cp.lat.toFixed(6))],
      },
    });
  }

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      name: map.name,
      attribution: map.dataSource,
      lastVerifiedDate: map.lastVerifiedDate,
      features,
    },
    null,
    2,
  );
}

export function parseGpxXml(xmlText: string): {
  name?: string;
  trackPoints: TrackPoint[];
  waypoints: TrailCheckpoint[];
} {
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, 'application/xml');
  if (xml.querySelector('parsererror')) {
    throw new Error('The selected file is not valid GPX XML.');
  }

  const nameEl = xml.querySelector('metadata > name, trk > name, rte > name');
  const name = nameEl?.textContent?.trim() || undefined;

  const rawPoints = Array.from(xml.querySelectorAll('trkpt, rtept'));
  const parsedTrack: TrackPoint[] = [];
  for (const el of rawPoints) {
    const lat = Number(el.getAttribute('lat'));
    const lng = Number(el.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      continue;
    }
    const eleText = el.querySelector('ele')?.textContent;
    const ele = eleText !== undefined && eleText !== null && eleText.trim() !== '' ? Number(eleText) : undefined;
    parsedTrack.push({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      ...(ele !== undefined && Number.isFinite(ele) ? { ele: Math.round(ele) } : {}),
    });
  }

  // Downsample politely if huge so it remains compact & fast inside Firestore (max ~350 points)
  let trackPoints = parsedTrack;
  if (parsedTrack.length > 350) {
    const step = (parsedTrack.length - 1) / 349;
    trackPoints = [];
    for (let i = 0; i < 350; i += 1) {
      trackPoints.push(parsedTrack[Math.round(i * step)]);
    }
  }

  const wptEls = Array.from(xml.querySelectorAll('wpt')).slice(0, 40);
  const waypoints: TrailCheckpoint[] = [];
  wptEls.forEach((el, idx) => {
    const lat = Number(el.getAttribute('lat'));
    const lng = Number(el.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const wName = el.querySelector('name')?.textContent?.trim() || `Waypoint ${idx + 1}`;
    const desc = el.querySelector('desc')?.textContent?.trim() || 'Imported from uploaded GPX file.';
    const eleText = el.querySelector('ele')?.textContent;
    const ele = eleText && Number.isFinite(Number(eleText)) ? Math.round(Number(eleText)) : undefined;
    const prev = waypoints[waypoints.length - 1];
    const distanceFromPrevKm = prev
      ? Number(haversineKm(prev.lat, prev.lng, lat, lng).toFixed(1))
      : 0;
    waypoints.push({
      id: `gpx-wpt-${idx + 1}`,
      name: wName.slice(0, 80),
      kind: idx === 0 ? 'start' : idx === wptEls.length - 1 ? 'destination' : 'landmark',
      location: 'Imported GPX waypoint',
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      gpsVerified: true,
      elevationM: ele,
      distanceFromPrevKm,
      description: desc.slice(0, 300),
      facilities: [],
    });
  });

  if (trackPoints.length < 2 && waypoints.length < 2) {
    throw new Error('No usable track points or waypoints were found in this GPX file.');
  }

  return { name, trackPoints, waypoints };
}

export function downloadGpxFile(map: TrailMapRecord): void {
  const xml = buildGpxXml(map);
  triggerBlobDownload(
    new Blob([xml], { type: 'application/gpx+xml;charset=utf-8' }),
    `${slugify(map.name)}-trailrail.gpx`,
  );
}

export function downloadGeoJsonFile(map: TrailMapRecord): void {
  const json = buildGeoJson(map);
  triggerBlobDownload(
    new Blob([json], { type: 'application/geo+json;charset=utf-8' }),
    `${slugify(map.name)}-trailrail.geojson`,
  );
}

export async function downloadIllustratedMapPng(map: TrailMapRecord): Promise<void> {
  if (map.customIllustrationUrl && map.customIllustrationUrl.startsWith('data:image/')) {
    const res = await fetch(map.customIllustrationUrl);
    const blob = await res.blob();
    triggerBlobDownload(blob, `${slugify(map.name)}-illustrated-map.png`);
    return;
  }
  const svg = renderIllustratedMapSvgMarkup(map, { theme: 'print' });
  const pngUrl = await svgToPngDataUrl(svg, 2400, 1500);
  const res = await fetch(pngUrl);
  const blob = await res.blob();
  triggerBlobDownload(blob, `${slugify(map.name)}-illustrated-map.png`);
}

export async function downloadNavigationMapPdf(map: TrailMapRecord): Promise<void> {
  const stats = computeRouteStats(map);
  const svg = renderIllustratedMapSvgMarkup(map, { theme: 'print' });
  const pngUrl = await svgToPngDataUrl(svg, 2400, 1500);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 297
  const pageH = doc.internal.pageSize.getHeight(); // 210

  // Warm paper background
  doc.setFillColor(246, 242, 233);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Top masthead strip
  doc.setFillColor(36, 75, 54);
  doc.rect(10, 8, pageW - 20, 17, 'F');
  doc.setTextColor(250, 247, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`TRAILRAIL  |  ${map.name.toUpperCase()} — NAVIGATION MAP SHEET`, 15, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `${map.region}, ${map.state}   •   Difficulty: ${map.difficulty}   •   ${getVerificationMeta(map.verificationLevel).shortLabel}   •   Verified: ${map.lastVerifiedDate}`,
    15,
    21.5,
  );

  // Embedded high-res illustrated topographic map
  const mapX = 10;
  const mapY = 28;
  const mapW = pageW - 20;
  const mapH = 138;
  doc.addImage(pngUrl, 'PNG', mapX, mapY, mapW, mapH, undefined, 'FAST');

  // Compact waypoint quick-reference strip
  const boxY = 169;
  doc.setFillColor(253, 251, 247);
  doc.setDrawColor(207, 193, 170);
  doc.rect(10, boxY, pageW - 20, 24, 'FD');

  doc.setTextColor(36, 75, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  const summaryLine = `DISTANCE: ${stats.totalDistanceKm !== null ? `${stats.isApproximateDistance ? '~' : ''}${stats.totalDistanceKm} km` : 'N/A'}   |   DURATION: ${map.typicalDuration}   |   MAX ELEV: ${stats.maxElevationM ? `${stats.maxElevationM} m` : 'N/A'}   |   GAIN: ${stats.totalGainM !== null ? `+${stats.totalGainM} m` : 'N/A'}   |   ROUTE TYPE: ${map.routeType}`;
  doc.text(summaryLine.slice(0, 145), 14, boxY + 5.5);

  doc.setTextColor(42, 32, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  const cols = 4;
  const colW = (pageW - 28) / cols;
  map.checkpoints.slice(0, 8).forEach((cp, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = 14 + col * colW;
    const y = boxY + 11.5 + row * 5.2;
    const text = `${idx + 1}. ${cp.name} (${cp.elevationM ?? '—'}m) ${cp.lat.toFixed(4)}°N, ${cp.lng.toFixed(4)}°E`;
    doc.text(text.slice(0, 46), x, y);
  });

  // Safety & source footer
  doc.setTextColor(92, 71, 53);
  doc.setFontSize(6.5);
  const footerLines = doc.splitTextToSize(
    `Source: ${map.dataSource}  |  ${ROUTE_SAFETY_DISCLAIMER}`,
    pageW - 20,
  );
  doc.text(footerLines.slice(0, 2), 10, 198.5);

  doc.save(`${slugify(map.name)}-navigation-map.pdf`);
}

export async function downloadCompleteTrekGuidePdf(map: TrailMapRecord): Promise<void> {
  const stats = computeRouteStats(map);
  const svg = renderIllustratedMapSvgMarkup(map, { theme: 'print' });
  const mapPng = await svgToPngDataUrl(svg, 2200, 1375);
  const elePng = renderElevationChartDataUrl(map);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 12;
  const contentW = pageW - margin * 2;

  const paintPageFrame = (pageNum: number, totalPages: number) => {
    doc.setFillColor(246, 242, 233);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(92, 71, 53);
    doc.text(
      `TrailRail Trek Guide  •  ${map.name} (${map.state})  •  Verified ${map.lastVerifiedDate}`,
      margin,
      pageH - 7,
    );
    doc.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, pageH - 7, { align: 'right' });
  };

  // --- PAGE 1: Overview, Key Metrics, Illustrated Map, Elevation Profile ---
  paintPageFrame(1, 3);
  doc.setFillColor(36, 75, 54);
  doc.rect(margin, 10, contentW, 28, 'F');
  doc.setTextColor(250, 247, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TRAILRAIL  •  COMPLETE TREK & NAVIGATION GUIDE', margin + 6, 17);
  doc.setFontSize(19);
  doc.text(map.name, margin + 6, 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${map.region}, ${map.state}   •   ${map.routeType}   •   ${getVerificationMeta(map.verificationLevel).label}`,
    margin + 6,
    33,
  );

  // Stat cards row
  const statItems = [
    { label: 'DIFFICULTY', value: map.difficulty },
    {
      label: 'DISTANCE',
      value:
        stats.totalDistanceKm !== null
          ? `${stats.isApproximateDistance ? '~' : ''}${stats.totalDistanceKm} km`
          : 'Unverified',
    },
    { label: 'DURATION', value: map.typicalDuration.split('(')[0].trim() },
    {
      label: 'MAX ELEVATION',
      value: stats.maxElevationM ? `${stats.maxElevationM.toLocaleString('en-IN')} m` : 'Unverified',
    },
    {
      label: 'ELEV. GAIN / LOSS',
      value:
        stats.totalGainM !== null && stats.totalLossM !== null
          ? `+${stats.totalGainM} / -${stats.totalLossM} m`
          : 'Unverified',
    },
  ];
  const cardW = (contentW - 8) / statItems.length;
  statItems.forEach((st, i) => {
    const x = margin + i * (cardW + 2);
    doc.setFillColor(253, 251, 247);
    doc.setDrawColor(207, 193, 170);
    doc.rect(x, 42, cardW, 16, 'FD');
    doc.setTextColor(92, 71, 53);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.text(st.label, x + 2.5, 47.2);
    doc.setTextColor(36, 75, 54);
    doc.setFontSize(8.6);
    doc.text(doc.splitTextToSize(st.value, cardW - 5)[0] || st.value, x + 2.5, 54);
  });

  // Route Overview
  doc.setTextColor(42, 32, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Route Overview', margin, 66);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const ovLines = doc.splitTextToSize(`${map.overview} ${map.distanceNote}`, contentW);
  doc.text(ovLines.slice(0, 4), margin, 71.5);

  // Illustrated Map
  const p1MapY = 89;
  const p1MapH = 116;
  doc.addImage(mapPng, 'PNG', margin, p1MapY, contentW, p1MapH, undefined, 'FAST');

  // Elevation Profile
  doc.setTextColor(42, 32, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    `Elevation Profile ${stats.isApproximateElevation ? '(Approximate Reference Elevations)' : '(From GPX Track)'}`,
    margin,
    213,
  );
  if (elePng) {
    doc.addImage(elePng, 'PNG', margin, 216, contentW, 50, undefined, 'FAST');
  } else {
    doc.setFillColor(253, 251, 247);
    doc.rect(margin, 216, contentW, 24, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Elevation profile data is unavailable or incomplete for this route.', margin + 4, 229);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(92, 71, 53);
  doc.text(doc.splitTextToSize(map.elevationSourceNote, contentW), margin, 271);

  // --- PAGE 2: Checkpoints & Waypoints Directory ---
  doc.addPage();
  paintPageFrame(2, 3);
  doc.setTextColor(36, 75, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Checkpoints & Navigation Waypoints — ${map.name}`, margin, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(92, 71, 53);
  doc.text(
    'Only documented waypoints and facilities are listed. Confirm seasonal lodge opening and water availability locally.',
    margin,
    26,
  );

  let y = 33;
  map.checkpoints.forEach((cp, idx) => {
    if (y > pageH - 36) return;
    doc.setFillColor(253, 251, 247);
    doc.setDrawColor(207, 193, 170);
    const blockH = 22.5;
    doc.rect(margin, y, contentW, blockH, 'FD');

    doc.setFillColor(36, 75, 54);
    doc.circle(margin + 5.5, y + 6, 3.1, 'F');
    doc.setTextColor(250, 247, 240);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(String(idx + 1), margin + 5.5, y + 7, { align: 'center' });

    doc.setTextColor(42, 32, 24);
    doc.setFontSize(9.5);
    doc.text(`${cp.name}  [${CHECKPOINT_KIND_META[cp.kind].label}]`, margin + 11, y + 6.8);

    doc.setTextColor(78, 54, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const metaRight = [
      cp.elevationM ? `${cp.elevationM.toLocaleString('en-IN')} m` : 'Elev. N/A',
      cp.distanceFromPrevKm ? `+${cp.distanceFromPrevKm} km` : 'Start',
      cp.durationFromPrev ? cp.durationFromPrev : '',
    ]
      .filter(Boolean)
      .join('  •  ');
    doc.text(metaRight, pageW - margin - 3, y + 6.8, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(92, 71, 53);
    const gpsLine = `Location: ${cp.location}   |   GPS: ${cp.gpsVerified ? `${cp.lat.toFixed(4)}°N, ${cp.lng.toFixed(4)}°E` : 'Unverified'}${cp.accommodation ? `   |   Stay: ${cp.accommodation}` : ''}`;
    doc.text(doc.splitTextToSize(gpsLine, contentW - 14)[0] || gpsLine, margin + 11, y + 11.8);

    doc.setTextColor(42, 32, 24);
    const descLine = `${cp.description}${cp.facilities.length ? ` Facilities: ${cp.facilities.join(', ')}.` : ''}`;
    const wrapped = doc.splitTextToSize(descLine, contentW - 14);
    doc.text(wrapped.slice(0, 2), margin + 11, y + 16);

    y += blockH + 2.4;
  });

  // --- PAGE 3: Difficulty, Hazards, Seasonal Window & Safety ---
  doc.addPage();
  paintPageFrame(3, 3);
  doc.setTextColor(36, 75, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Difficulty, Safety & Field Advisory — ${map.name}`, margin, 20);

  let sy = 29;
  const drawBulletSection = (title: string, items: string[], body?: string) => {
    doc.setFillColor(253, 251, 247);
    doc.setDrawColor(207, 193, 170);
    const lines: string[] = [];
    if (body) lines.push(...doc.splitTextToSize(body, contentW - 10));
    for (const item of items) {
      lines.push(...doc.splitTextToSize(`•  ${item}`, contentW - 10));
    }
    const h = Math.max(18, 10.5 + lines.length * 4.4);
    if (sy + h > pageH - 18) return;
    doc.rect(margin, sy, contentW, h, 'FD');
    doc.setTextColor(36, 75, 54);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(title, margin + 5, sy + 6.5);
    doc.setTextColor(42, 32, 24);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(lines, margin + 5, sy + 12);
    sy += h + 4;
  };

  drawBulletSection(`Difficulty Classification: ${map.difficulty}`, [], map.difficultyRationale);
  drawBulletSection(
    'Seasonal Accessibility & Status Note',
    map.statusNote ? [map.statusNote] : [],
    map.seasonalAccessibility,
  );
  if (map.majorAscents.length) drawBulletSection('Major Ascent Sections', map.majorAscents);
  if (map.difficultTerrain.length) drawBulletSection('Difficult Terrain Sections', map.difficultTerrain);
  if (map.weatherConsiderations.length) drawBulletSection('Weather Considerations', map.weatherConsiderations);
  if (map.safetyWarnings.length) drawBulletSection('Important Safety Warnings', map.safetyWarnings);
  if (map.exitPoints.length) drawBulletSection('Documented Exit & Access Points', map.exitPoints);
  drawBulletSection(
    'Data Source, Licensing & Disclaimer',
    [
      `Route ID: ${map.routeId}`,
      `Data Source: ${map.dataSource}`,
      `Last Verification Date: ${map.lastVerifiedDate}`,
      'Map tiles in the web app are credited to © OpenStreetMap contributors, © OpenTopoMap (CC-BY-SA), and © Esri.',
    ],
    ROUTE_SAFETY_DISCLAIMER,
  );

  doc.save(`${slugify(map.name)}-complete-trek-guide.pdf`);
}
