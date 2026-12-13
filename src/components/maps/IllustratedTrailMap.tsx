import { useEffect, useMemo, useRef, useState } from 'react';
import type { ThemeMode } from '../../data/accountStore';
import type {
  CheckpointKind,
  ElevationSample,
  TrailCheckpoint,
  TrailMapRecord,
} from '../../data/trailMapsData';
import {
  MAP_SVG_HEIGHT,
  MAP_SVG_WIDTH,
  createMapProjection,
  renderIllustratedMapSvgMarkup,
} from '../../utils/trailMapExports';
import { CHECKPOINT_KIND_META } from './checkpointMeta';

interface IllustratedTrailMapProps {
  map: TrailMapRecord;
  themeMode: ThemeMode;
  visibleKinds: Set<CheckpointKind>;
  selectedCheckpointId: string | null;
  hoveredSample: ElevationSample | null;
  onSelectCheckpoint: (cp: TrailCheckpoint) => void;
  onPickCoordinate: (coord: { lat: number; lng: number; source: string }) => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}

export function IllustratedTrailMap({
  map,
  themeMode,
  visibleKinds,
  selectedCheckpointId,
  hoveredSample,
  onSelectCheckpoint,
  onPickCoordinate,
  onToggleFullscreen,
  isFullscreen = false,
}: IllustratedTrailMapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showCustomArt, setShowCustomArt] = useState(Boolean(map.customIllustrationUrl));
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(
    null,
  );
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setShowCustomArt(Boolean(map.customIllustrationUrl));
  }, [map.routeId, map.customIllustrationUrl]);

  const projection = useMemo(
    () => createMapProjection(map, MAP_SVG_WIDTH, MAP_SVG_HEIGHT, true),
    [map],
  );

  // Render crisp SVG without static markers because accessible React buttons overlay at exact projected positions
  const svgMarkup = useMemo(
    () =>
      renderIllustratedMapSvgMarkup(map, {
        theme: themeMode === 'dark' ? 'dark' : 'light',
        width: MAP_SVG_WIDTH,
        height: MAP_SVG_HEIGHT,
        includeMarkers: false,
        visibleKinds,
        includePrintChrome: true,
      }),
    [map, themeMode, visibleKinds],
  );

  const [svgUrl, setSvgUrl] = useState<string>('');
  useEffect(() => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setSvgUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [svgMarkup]);

  const visibleCheckpoints = useMemo(
    () => map.checkpoints.filter((cp) => visibleKinds.has(cp.kind)),
    [map.checkpoints, visibleKinds],
  );

  const clampPan = (nx: number, ny: number, z: number) => {
    const stage = stageRef.current;
    if (!stage || z <= 1) return { x: 0, y: 0 };
    const maxX = (stage.clientWidth * (z - 1)) / 2;
    const maxY = (stage.clientHeight * (z - 1)) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(3, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOrigin.current) return;
    const dx = e.clientX - dragOrigin.current.x;
    const dy = e.clientY - dragOrigin.current.y;
    if (Math.hypot(dx, dy) > 4) {
      dragOrigin.current.moved = true;
    }
    if (zoom > 1) {
      setPan(clampPan(dragOrigin.current.panX + dx, dragOrigin.current.panY + dy, zoom));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOrigin.current;
    dragOrigin.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (origin && !origin.moved && !showCustomArt && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * MAP_SVG_WIDTH;
      const relY = ((e.clientY - rect.top) / rect.height) * MAP_SVG_HEIGHT;
      const coord = projection.unproject(relX, relY);
      if (Number.isFinite(coord.lat) && Number.isFinite(coord.lng)) {
        onPickCoordinate({
          lat: Number(coord.lat.toFixed(5)),
          lng: Number(coord.lng.toFixed(5)),
          source: 'Illustrated map (projected approx.)',
        });
      }
    }
  };

  const hoverPos = useMemo(() => {
    if (!hoveredSample || showCustomArt) return null;
    const pt = projection.project(hoveredSample.lat, hoveredSample.lng);
    return {
      leftPct: (pt.x / MAP_SVG_WIDTH) * 100,
      topPct: (pt.y / MAP_SVG_HEIGHT) * 100,
    };
  }, [hoveredSample, projection, showCustomArt]);

  return (
    <div
      ref={stageRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low select-none touch-none ${
        isFullscreen ? 'h-[78vh] flex items-center justify-center' : 'aspect-[16/10]'
      } ${zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-crosshair'}`}
    >
      <div
        ref={canvasRef}
        className={`relative ${isFullscreen ? 'w-full max-w-[1240px] aspect-[16/10]' : 'w-full h-full'} transition-transform duration-100 ease-out origin-center`}
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {showCustomArt && map.customIllustrationUrl ? (
          <img
            src={map.customIllustrationUrl}
            alt={`Custom illustrated trail map for ${map.name}`}
            className="w-full h-full object-contain bg-surface-container-low"
            draggable={false}
          />
        ) : (
          <>
            {svgUrl && (
              <img
                src={svgUrl}
                alt={`Illustrated topographic map of ${map.name}`}
                className="w-full h-full object-cover block"
                draggable={false}
              />
            )}

            {/* Elevation-hover travelling marker */}
            {hoverPos && (
              <div
                aria-hidden="true"
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
                style={{ left: `${hoverPos.leftPct}%`, top: `${hoverPos.topPct}%` }}
              >
                <span className="block w-6 h-6 rounded-full bg-secondary/40 animate-ping absolute -inset-1" />
                <span className="relative block w-4 h-4 rounded-full bg-secondary border-2 border-white shadow-md" />
              </div>
            )}

            {/* Accessible interactive checkpoint marker buttons */}
            {visibleCheckpoints.map((cp) => {
              const p = projection.project(cp.lat, cp.lng);
              const leftPct = (p.x / MAP_SVG_WIDTH) * 100;
              const topPct = (p.y / MAP_SVG_HEIGHT) * 100;
              const meta = CHECKPOINT_KIND_META[cp.kind];
              const isSelected = cp.id === selectedCheckpointId;
              const isEndpoint = cp.kind === 'start' || cp.kind === 'destination';
              return (
                <button
                  key={cp.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCheckpoint(cp);
                  }}
                  aria-label={`${cp.name}, ${meta.label}${cp.elevationM ? `, ${cp.elevationM} meters` : ''}`}
                  aria-pressed={isSelected}
                  title={`${cp.name}${cp.elevationM ? ` (${cp.elevationM} m)` : ''}`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center border-2 border-[#FAF7F0] shadow-md transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-primary ${
                    isSelected
                      ? 'z-30 scale-125 ring-4 ring-secondary/60'
                      : 'z-10 hover:scale-115'
                  } ${isEndpoint ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-6 h-6 sm:w-7 sm:h-7'}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    backgroundColor: meta.color,
                  }}
                >
                  <span
                    className={`material-symbols-outlined text-[#FAF7F0] ${
                      isEndpoint ? 'text-[15px] sm:text-[17px]' : 'text-[13px] sm:text-[14px]'
                    }`}
                    aria-hidden="true"
                  >
                    {meta.icon}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* Top-right Zoom & Artwork Controls (offset cleanly below compass rose) */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1.5 bg-surface-container-lowest/95 border border-outline-variant rounded-md p-1 shadow-sm">
        <button
          type="button"
          onClick={() => adjustZoom(0.4)}
          aria-label="Zoom in illustrated map"
          title="Zoom in"
          className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            add
          </span>
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(-0.4)}
          aria-label="Zoom out illustrated map"
          title="Zoom out"
          className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            remove
          </span>
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="Reset illustrated map view"
          title="Reset view"
          className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            fit_screen
          </span>
        </button>
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen map' : 'Expand fullscreen map'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer border-t border-outline-variant pt-1"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              {isFullscreen ? 'close_fullscreen' : 'open_in_full'}
            </span>
          </button>
        )}
      </div>

      {/* Toggle if admin uploaded custom illustrated artwork */}
      {map.customIllustrationUrl && (
        <div className="absolute left-3 top-3 z-30 flex items-center gap-1 bg-surface-container-lowest/95 border border-outline-variant rounded-md p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setShowCustomArt(true)}
            className={`px-2.5 py-1 rounded text-label-sm font-body cursor-pointer transition-colors ${
              showCustomArt
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Uploaded Map
          </button>
          <button
            type="button"
            onClick={() => setShowCustomArt(false)}
            className={`px-2.5 py-1 rounded text-label-sm font-body cursor-pointer transition-colors ${
              !showCustomArt
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Interactive Vector
          </button>
        </div>
      )}
    </div>
  );
}
