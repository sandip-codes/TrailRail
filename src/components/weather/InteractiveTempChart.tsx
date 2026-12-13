import { useMemo, useState } from 'react';
import type { HourlyForecastPoint } from '../../services/weatherService';

interface InteractiveTempChartProps {
  points: HourlyForecastPoint[];
  timezoneAbbreviation: string;
}

export function InteractiveTempChart({
  points,
  timezoneAbbreviation,
}: InteractiveTempChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const chartData = useMemo(() => {
    const slice = points.slice(0, 24);
    if (slice.length === 0) return null;

    const width = 760;
    const height = 220;
    const padLeft = 42;
    const padRight = 18;
    const padTop = 22;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const temps = slice.map((p) => p.temperatureC);
    const rawMin = Math.min(...temps);
    const rawMax = Math.max(...temps);
    const minT = Math.floor(rawMin - 2);
    const maxT = Math.ceil(rawMax + 2);
    const spanT = Math.max(4, maxT - minT);

    const coords = slice.map((pt, idx) => {
      const x =
        slice.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (slice.length - 1)) * plotW;
      const y = padTop + ((maxT - pt.temperatureC) / spanT) * plotH;
      const rainPct = pt.precipitationProbPct ?? 0;
      const rainBarH = (rainPct / 100) * (plotH * 0.32);
      return {
        idx,
        x,
        y,
        rainPct,
        rainBarH,
        point: pt,
      };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : '';

    const yTicks = [maxT, Math.round((maxT + minT) / 2), minT].map((val) => ({
      val,
      y: padTop + ((maxT - val) / spanT) * plotH,
    }));

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      coords,
      linePath,
      areaPath,
      yTicks,
    };
  }, [points]);

  if (!chartData) return null;

  const activeIdx = Math.min(selectedIndex, chartData.coords.length - 1);
  const activeCoord = chartData.coords[activeIdx];
  const activePoint = activeCoord.point;

  const handlePointer = (clientX: number, svgEl: SVGSVGElement) => {
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((clientX - rect.left) / rect.width) * chartData.width;
    let nearestIdx = 0;
    let bestDist = Infinity;
    chartData.coords.forEach((c) => {
      const d = Math.abs(c.x - svgX);
      if (d < bestDist) {
        bestDist = d;
        nearestIdx = c.idx;
      }
    });
    setSelectedIndex(nearestIdx);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Interactive readout strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant/80">
        <div className="flex flex-wrap items-center gap-3 text-body-sm">
          <span className="font-mono font-semibold text-on-surface tabular-nums">
            {activePoint.dayLabel} · {activePoint.hourLabel} ({timezoneAbbreviation})
          </span>
          <span className="font-mono text-title-md text-primary tabular-nums">
            {activePoint.temperatureC.toFixed(1)}°C
          </span>
          <span className="text-on-surface-variant">{activePoint.conditionLabel}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-label-sm text-on-surface-variant tabular-nums">
          <span>
            Rain Prob: {activePoint.precipitationProbPct !== null ? `${activePoint.precipitationProbPct}%` : '—'}
          </span>
          <span>Wind: {Math.round(activePoint.windSpeedKmh)} km/h</span>
          {activePoint.precipitationMm > 0 && (
            <span>Precip: {activePoint.precipitationMm.toFixed(1)} mm</span>
          )}
        </div>
      </div>

      {/* Responsive interactive SVG chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartData.width} ${chartData.height}`}
          role="img"
          aria-label="24-hour temperature and precipitation probability forecast chart"
          className="w-full min-w-[540px] h-auto select-none touch-pan-y cursor-crosshair"
          onMouseMove={(e) => handlePointer(e.clientX, e.currentTarget)}
          onClick={(e) => handlePointer(e.clientX, e.currentTarget)}
          onTouchStart={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX, e.currentTarget);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX, e.currentTarget);
          }}
        >
          <defs>
            <linearGradient id="trailTempAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B68A5C" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#B68A5C" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Horizontal reference gridlines */}
          {chartData.yTicks.map((tick) => (
            <g key={tick.val}>
              <line
                x1={chartData.padLeft}
                y1={tick.y}
                x2={chartData.width - chartData.padRight}
                y2={tick.y}
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeDasharray="4 4"
              />
              <text
                x={chartData.padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="currentColor"
                fillOpacity="0.68"
                className="font-mono tabular-nums"
              >
                {tick.val}°
              </text>
            </g>
          ))}

          {/* Rain probability subtle vertical bars */}
          {chartData.coords.map((c) =>
            c.rainBarH > 0 ? (
              <rect
                key={`rain-${c.idx}`}
                x={c.x - 5}
                y={chartData.padTop + chartData.plotH - c.rainBarH}
                width={10}
                height={c.rainBarH}
                rx={2}
                fill="#3E7C9E"
                fillOpacity={c.idx === activeIdx ? 0.45 : 0.2}
              />
            ) : null,
          )}

          {/* Temperature curve area and stroke */}
          <path d={chartData.areaPath} fill="url(#trailTempAreaGrad)" />
          <path
            d={chartData.linePath}
            fill="none"
            stroke="#B68A5C"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Active vertical crosshair */}
          <line
            x1={activeCoord.x}
            y1={chartData.padTop}
            x2={activeCoord.x}
            y2={chartData.padTop + chartData.plotH}
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />

          {/* Data nodes + X-axis labels every 3 hours */}
          {chartData.coords.map((c) => {
            const isSelected = c.idx === activeIdx;
            const showTick = c.idx % 3 === 0 || c.idx === chartData.coords.length - 1;
            return (
              <g key={`pt-${c.idx}`}>
                {(showTick || isSelected) && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isSelected ? 5.5 : 3}
                    fill={isSelected ? '#244B36' : '#B68A5C'}
                    stroke="#FAF7F0"
                    strokeWidth={isSelected ? 2 : 1.2}
                  />
                )}
                {showTick && (
                  <text
                    x={c.x}
                    y={chartData.height - 12}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="currentColor"
                    fillOpacity={isSelected ? 0.95 : 0.65}
                    fontWeight={isSelected ? '600' : '400'}
                    className="font-mono"
                  >
                    {c.point.hourLabel.replace(':00 ', '')}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-on-surface-variant">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-[#B68A5C]" aria-hidden="true" />
            <span>Temperature (°C)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#3E7C9E]/45" aria-hidden="true" />
            <span>Rain probability (%)</span>
          </span>
        </div>
        <span>Hover or tap along the curve to inspect hourly readings</span>
      </div>
    </div>
  );
}
