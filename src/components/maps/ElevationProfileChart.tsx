import { useMemo, useRef, useState } from 'react';
import {
  samplePointAtDistance,
  type ComputedRouteStats,
  type ElevationSample,
  type TrailCheckpoint,
  type TrailMapRecord,
} from '../../data/trailMapsData';
import { CHECKPOINT_KIND_META } from './checkpointMeta';

interface ElevationProfileChartProps {
  map: TrailMapRecord;
  stats: ComputedRouteStats;
  selectedCheckpointId: string | null;
  hoveredSample: ElevationSample | null;
  onHoverSample: (sample: ElevationSample | null) => void;
  onSelectCheckpoint: (cp: TrailCheckpoint) => void;
}

const CHART_W = 860;
const CHART_H = 220;
const PAD_L = 56;
const PAD_R = 24;
const PAD_T = 20;
const PAD_B = 40;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

export function ElevationProfileChart({
  map,
  stats,
  selectedCheckpointId,
  hoveredSample,
  onHoverSample,
  onSelectCheckpoint,
}: ElevationProfileChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [showLegs, setShowLegs] = useState(false);

  const geometry = useMemo(() => {
    if (!stats.hasElevation || stats.samples.length < 2) return null;
    const minE = Math.floor((stats.minElevationM ?? 0) / 200) * 200;
    const maxE = Math.ceil((stats.maxElevationM ?? 1000) / 200) * 200;
    const eleSpan = Math.max(200, maxE - minE);
    const maxDist = Math.max(0.1, stats.samples[stats.samples.length - 1].distanceKm);

    const xOf = (km: number) => PAD_L + (km / maxDist) * PLOT_W;
    const yOf = (ele: number) => PAD_T + PLOT_H - ((ele - minE) / eleSpan) * PLOT_H;

    const linePath = stats.samples
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(s.distanceKm).toFixed(1)} ${yOf(s.elevationM).toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${xOf(maxDist).toFixed(1)} ${PAD_T + PLOT_H} L ${xOf(stats.samples[0].distanceKm).toFixed(1)} ${PAD_T + PLOT_H} Z`;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: Math.round(minE + eleSpan * t),
      y: yOf(minE + eleSpan * t),
    }));

    return { minE, maxE, eleSpan, maxDist, xOf, yOf, linePath, areaPath, yTicks };
  }, [stats]);

  const handlePointer = (clientX: number) => {
    if (!svgRef.current || !geometry) return;
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * CHART_W;
    const clamped = Math.max(PAD_L, Math.min(PAD_L + PLOT_W, svgX));
    const ratio = (clamped - PAD_L) / PLOT_W;
    const km = ratio * geometry.maxDist;
    const sample = samplePointAtDistance(stats.samples, km);
    onHoverSample(sample);
  };

  return (
    <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-headline text-headline-sm text-on-surface">
            Elevation Profile &amp; Route Statistics
          </h3>
          <p className="font-body text-body-sm text-on-surface-variant">
            {stats.hasElevation
              ? `Hover or slide across the chart to pinpoint elevation on the map.${stats.isApproximateElevation ? ' Figures reflect approximate reference elevations.' : ' Computed directly from the uploaded GPX track.'}`
              : 'Elevation data is currently unavailable or incomplete for this route.'}
          </p>
        </div>
        {stats.legChanges.length > 0 && (
          <button
            type="button"
            onClick={() => setShowLegs((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-outline-variant bg-surface-container-low text-on-surface font-body text-label-sm hover:border-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {showLegs ? 'expand_less' : 'elevation'}
            </span>
            <span>{showLegs ? 'Hide Stage Breakdown' : 'Stage Elevation Changes'}</span>
          </button>
        )}
      </div>

      {/* 6 Core Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {
            label: 'Total Distance',
            value:
              stats.totalDistanceKm !== null
                ? `${stats.isApproximateDistance ? '~' : ''}${stats.totalDistanceKm} km`
                : 'Unavailable',
          },
          {
            label: 'Start Elevation',
            value:
              stats.startElevationM !== null
                ? `${stats.startElevationM.toLocaleString('en-IN')} m`
                : 'Unavailable',
          },
          {
            label: 'Max Elevation',
            value:
              stats.maxElevationM !== null
                ? `${stats.maxElevationM.toLocaleString('en-IN')} m`
                : 'Unavailable',
          },
          {
            label: 'Min Elevation',
            value:
              stats.minElevationM !== null
                ? `${stats.minElevationM.toLocaleString('en-IN')} m`
                : 'Unavailable',
          },
          {
            label: 'Elev. Gain',
            value:
              stats.totalGainM !== null
                ? `+${stats.totalGainM.toLocaleString('en-IN')} m`
                : 'Unavailable',
          },
          {
            label: 'Elev. Loss',
            value:
              stats.totalLossM !== null
                ? `−${stats.totalLossM.toLocaleString('en-IN')} m`
                : 'Unavailable',
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-md bg-surface-container-low border border-outline-variant/60 px-3 py-2 flex flex-col"
          >
            <span className="font-body text-label-sm text-on-surface-variant">{metric.label}</span>
            <span className="font-mono text-title-md text-on-surface tabular-nums">
              {metric.value}
            </span>
          </div>
        ))}
      </div>

      {/* Interactive SVG Graph */}
      {geometry ? (
        <div className="relative w-full">
          {hoveredSample && (
            <div className="mb-2 flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-md bg-secondary-container text-on-secondary-container font-body text-label-sm">
              <span className="font-mono tabular-nums font-semibold">
                {stats.isApproximateElevation ? '~' : ''}
                {hoveredSample.elevationM.toLocaleString('en-IN')} m
              </span>
              <span className="font-mono tabular-nums">
                at {hoveredSample.distanceKm.toFixed(1)} km
              </span>
              <span className="font-mono tabular-nums opacity-85">
                {hoveredSample.lat.toFixed(4)}°N, {hoveredSample.lng.toFixed(4)}°E
              </span>
              {hoveredSample.checkpointName && (
                <span className="font-semibold">• {hoveredSample.checkpointName}</span>
              )}
            </div>
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            className="w-full h-48 sm:h-56 cursor-crosshair touch-pan-y block"
            role="img"
            aria-label={`Interactive elevation profile for ${map.name}`}
            onPointerMove={(e) => handlePointer(e.clientX)}
            onPointerDown={(e) => handlePointer(e.clientX)}
            onPointerLeave={() => onHoverSample(null)}
          >
            <defs>
              <linearGradient id={`eleFill-${map.routeId}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#244B36" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#B68A5C" stopOpacity="0.06" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {geometry.yTicks.map((tick) => (
              <g key={tick.val}>
                <line
                  x1={PAD_L}
                  y1={tick.y}
                  x2={CHART_W - PAD_R}
                  y2={tick.y}
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeDasharray="3 4"
                />
                <text
                  x={PAD_L - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  className="fill-on-surface-variant text-[10px] font-mono"
                >
                  {tick.val}m
                </text>
              </g>
            ))}

            {/* Fill & stroke */}
            <path d={geometry.areaPath} fill={`url(#eleFill-${map.routeId})`} />
            <path
              d={geometry.linePath}
              fill="none"
              className="stroke-primary"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />

            {/* Checkpoint vertical stems & clickable dots */}
            {map.checkpoints.map((cp, idx) => {
              if (typeof cp.elevationM !== 'number') return null;
              const km = stats.checkpointCumulativeKm[cp.id];
              if (typeof km !== 'number') return null;
              const cx = geometry.xOf(Math.min(geometry.maxDist, km));
              const cy = geometry.yOf(cp.elevationM);
              const selected = cp.id === selectedCheckpointId;
              const showLabel =
                map.checkpoints.length <= 7 ||
                idx === 0 ||
                idx === map.checkpoints.length - 1 ||
                idx % 2 === 0;
              const clampedLabelX = Math.max(PAD_L + 28, Math.min(CHART_W - PAD_R - 28, cx));
              return (
                <g key={cp.id}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx}
                    y2={PAD_T + PLOT_H}
                    stroke="currentColor"
                    strokeOpacity={selected ? '0.45' : '0.16'}
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={selected ? 6.5 : 4.5}
                    fill={CHECKPOINT_KIND_META[cp.kind].color}
                    stroke="#FAF7F0"
                    strokeWidth="2"
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCheckpoint(cp);
                    }}
                  >
                    <title>
                      {cp.name} — {cp.elevationM.toLocaleString('en-IN')} m ({km.toFixed(1)} km)
                    </title>
                  </circle>
                  {showLabel && (
                    <text
                      x={clampedLabelX}
                      y={PAD_T + PLOT_H + 17}
                      textAnchor="middle"
                      className="fill-on-surface-variant text-[9.5px] font-body"
                    >
                      {cp.name.length > 13 ? `${cp.name.slice(0, 12)}…` : cp.name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Active hover scrubber */}
            {hoveredSample && (
              <g pointerEvents="none">
                <line
                  x1={geometry.xOf(hoveredSample.distanceKm)}
                  y1={PAD_T}
                  x2={geometry.xOf(hoveredSample.distanceKm)}
                  y2={PAD_T + PLOT_H}
                  stroke="#B68A5C"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
                <circle
                  cx={geometry.xOf(hoveredSample.distanceKm)}
                  cy={geometry.yOf(hoveredSample.elevationM)}
                  r="6"
                  fill="#B68A5C"
                  stroke="#FAF7F0"
                  strokeWidth="2.2"
                />
              </g>
            )}
          </svg>
        </div>
      ) : (
        <div className="rounded-md bg-surface-container-low border border-dashed border-outline-variant p-gutter-lg text-center">
          <p className="font-body text-body-md text-on-surface-variant">
            No verified elevation samples are available for this route yet. Statistics are withheld
            to avoid displaying fabricated elevation values.
          </p>
        </div>
      )}

      {/* Stage-by-stage delta chips */}
      {showLegs && stats.legChanges.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-outline-variant">
          {stats.legChanges.map((leg) => {
            const isClimb = (leg.deltaM ?? 0) >= 0;
            return (
              <div
                key={`${leg.fromId}-${leg.toId}`}
                className="rounded-md bg-surface-container-low px-3 py-2 flex items-center justify-between gap-2 text-body-sm"
              >
                <div className="min-w-0">
                  <p className="font-body font-medium text-on-surface truncate">
                    {leg.fromName} → {leg.toName}
                  </p>
                  <p className="font-body text-label-sm text-on-surface-variant">
                    {leg.distanceKm !== null ? `~${leg.distanceKm} km` : 'Distance N/A'}
                    {leg.duration ? ` • ${leg.duration}` : ''}
                  </p>
                </div>
                <span
                  className={`font-mono text-label-sm font-semibold tabular-nums shrink-0 ${
                    leg.deltaM === null
                      ? 'text-on-surface-variant'
                      : isClimb
                        ? 'text-primary'
                        : 'text-secondary'
                  }`}
                >
                  {leg.deltaM === null ? '—' : `${isClimb ? '+' : ''}${leg.deltaM} m`}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <p className="font-body text-label-sm text-on-surface-variant">{map.elevationSourceNote}</p>
    </div>
  );
}
