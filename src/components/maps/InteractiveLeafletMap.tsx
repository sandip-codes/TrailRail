import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  getActivePolylinePoints,
  type CheckpointKind,
  type ElevationSample,
  type MapLayerId,
  type TrailCheckpoint,
  type TrailMapRecord,
} from '../../data/trailMapsData';
import { CHECKPOINT_KIND_META } from './checkpointMeta';

interface InteractiveLeafletMapProps {
  map: TrailMapRecord;
  layer: Exclude<MapLayerId, 'illustrated'>;
  visibleKinds: Set<CheckpointKind>;
  selectedCheckpointId: string | null;
  hoveredSample: ElevationSample | null;
  isOnline: boolean;
  onSelectCheckpoint: (cp: TrailCheckpoint) => void;
  onPickCoordinate: (coord: { lat: number; lng: number; source: string }) => void;
  onSwitchToIllustrated: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}

interface TileProviderConfig {
  url: string;
  overlayUrl?: string;
  attribution: string;
  maxZoom: number;
  label: string;
}

const TILE_PROVIDERS: Record<Exclude<MapLayerId, 'illustrated'>, TileProviderConfig> = {
  terrain: {
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors, SRTM | Map style: &copy; <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a> (CC-BY-SA)',
    maxZoom: 16,
    label: 'Terrain (OpenTopoMap SRTM Contours)',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxZoom: 17,
    label: 'Satellite (Esri World Imagery)',
  },
  standard: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    maxZoom: 18,
    label: 'Street / Standard (OpenStreetMap)',
  },
  hybrid: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    overlayUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and Esri Boundaries &amp; Places',
    maxZoom: 17,
    label: 'Hybrid (Satellite + Labels)',
  },
};

function createCheckpointDivIcon(cp: TrailCheckpoint, selected: boolean): L.DivIcon {
  const meta = CHECKPOINT_KIND_META[cp.kind];
  const isEndpoint = cp.kind === 'start' || cp.kind === 'destination';
  const size = isEndpoint ? 32 : 26;
  const ring = selected
    ? 'box-shadow: 0 0 0 4px rgba(182, 138, 92, 0.72), 0 3px 10px rgba(0,0,0,0.4); transform: scale(1.16);'
    : 'box-shadow: 0 2px 6px rgba(0,0,0,0.35);';
  const html = `
    <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};border:2.2px solid #FAF7F0;display:flex;align-items:center;justify-content:center;${ring}">
      <svg width="${size - 10}" height="${size - 10}" viewBox="-6 -6 12 12" aria-hidden="true">
        ${meta.svgSymbol}
      </svg>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'trailrail-leaflet-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function InteractiveLeafletMap({
  map,
  layer,
  visibleKinds,
  selectedCheckpointId,
  hoveredSample,
  isOnline,
  onSelectCheckpoint,
  onPickCoordinate,
  onSwitchToIllustrated,
  onToggleFullscreen,
  isFullscreen = false,
}: InteractiveLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const tileOverlayRef = useRef<L.TileLayer | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const hoverMarkerRef = useRef<L.CircleMarker | null>(null);
  const pickedMarkerRef = useRef<L.CircleMarker | null>(null);
  const lastFittedRouteKeyRef = useRef<string>('');
  const onPickRef = useRef(onPickCoordinate);
  const onSelectRef = useRef(onSelectCheckpoint);
  const [tileWarning, setTileWarning] = useState(false);

  onPickRef.current = onPickCoordinate;
  onSelectRef.current = onSelectCheckpoint;

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const instance = L.map(el, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
    });

    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(instance);

    routeGroupRef.current = L.layerGroup().addTo(instance);
    markersGroupRef.current = L.layerGroup().addTo(instance);

    instance.on('click', (evt: L.LeafletMouseEvent) => {
      const { lat, lng } = evt.latlng;
      if (pickedMarkerRef.current) {
        pickedMarkerRef.current.setLatLng([lat, lng]);
      } else {
        pickedMarkerRef.current = L.circleMarker([lat, lng], {
          radius: 5.5,
          color: '#FAF7F0',
          weight: 2,
          fillColor: '#244B36',
          fillOpacity: 0.95,
        }).addTo(instance);
      }
      onPickRef.current({
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        source: 'Interactive map click (WGS84)',
      });
    });

    mapRef.current = instance;
    return () => {
      instance.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      tileOverlayRef.current = null;
      routeGroupRef.current = null;
      markersGroupRef.current = null;
      hoverMarkerRef.current = null;
      pickedMarkerRef.current = null;
      lastFittedRouteKeyRef.current = '';
    };
  }, []);

  // Switch tile layer (and hybrid label overlay if configured)
  useEffect(() => {
    const instance = mapRef.current;
    if (!instance) return;
    if (tileLayerRef.current) {
      instance.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    if (tileOverlayRef.current) {
      instance.removeLayer(tileOverlayRef.current);
      tileOverlayRef.current = null;
    }
    setTileWarning(false);

    const provider = TILE_PROVIDERS[layer];
    const nextLayer = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
      crossOrigin: true,
    });
    let errors = 0;
    nextLayer.on('tileerror', () => {
      errors += 1;
      if (errors >= 4) setTileWarning(true);
    });
    nextLayer.on('tileload', () => {
      setTileWarning(false);
    });
    nextLayer.addTo(instance);
    tileLayerRef.current = nextLayer;

    if (provider.overlayUrl) {
      const overlay = L.tileLayer(provider.overlayUrl, {
        maxZoom: provider.maxZoom,
        crossOrigin: true,
        pane: 'overlayPane',
      });
      overlay.addTo(instance);
      tileOverlayRef.current = overlay;
    }
  }, [layer]);

  // Draw route polyline & fit bounds when route changes (preserve zoom when switching map layers)
  useEffect(() => {
    const instance = mapRef.current;
    const routeGroup = routeGroupRef.current;
    if (!instance || !routeGroup) return;
    routeGroup.clearLayers();

    const routeKey = `${map.routeId}:${map.destinationId}`;
    const routeChanged = lastFittedRouteKeyRef.current !== routeKey;
    if (routeChanged && pickedMarkerRef.current) {
      instance.removeLayer(pickedMarkerRef.current);
      pickedMarkerRef.current = null;
    }

    const pts = getActivePolylinePoints(map);
    const highContrastLine = layer === 'satellite' || layer === 'hybrid';
    if (pts.length >= 2) {
      const latLngs: L.LatLngExpression[] = pts.map((p) => [p.lat, p.lng]);
      const isRef = map.verificationLevel !== 'verified_gpx';
      // Halo casing for high legibility on terrain, satellite, hybrid & standard tiles
      L.polyline(latLngs, {
        color: '#FAF7F0',
        weight: 7,
        opacity: 0.92,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routeGroup);

      const mainLine = L.polyline(latLngs, {
        color: highContrastLine ? '#E2A96F' : '#A04622',
        weight: 3.8,
        opacity: 0.98,
        dashArray: isRef ? '10 7' : undefined,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routeGroup);

      if (routeChanged) {
        instance.fitBounds(mainLine.getBounds(), { padding: [46, 46], maxZoom: 14 });
        lastFittedRouteKeyRef.current = routeKey;
      }
    } else if (map.checkpoints.length === 1 && routeChanged) {
      instance.setView([map.checkpoints[0].lat, map.checkpoints[0].lng], 13);
      lastFittedRouteKeyRef.current = routeKey;
    }
  }, [map, layer]);

  // Render checkpoint markers
  useEffect(() => {
    const markersGroup = markersGroupRef.current;
    if (!markersGroup) return;
    markersGroup.clearLayers();

    map.checkpoints
      .filter((cp) => visibleKinds.has(cp.kind))
      .forEach((cp) => {
        const marker = L.marker([cp.lat, cp.lng], {
          icon: createCheckpointDivIcon(cp, cp.id === selectedCheckpointId),
          title: `${cp.name}${cp.elevationM ? ` (${cp.elevationM} m)` : ''}`,
          alt: `${cp.name} — ${CHECKPOINT_KIND_META[cp.kind].label}`,
          zIndexOffset: cp.id === selectedCheckpointId ? 600 : 100,
        });
        marker.bindTooltip(
          `${cp.name}${cp.elevationM ? ` • ${cp.elevationM.toLocaleString('en-IN')} m` : ''}`,
          { direction: 'top', offset: [0, -14], opacity: 0.96 },
        );
        marker.on('click', (evt) => {
          L.DomEvent.stopPropagation(evt);
          onSelectRef.current(cp);
        });
        marker.addTo(markersGroup);
      });
  }, [map.checkpoints, visibleKinds, selectedCheckpointId]);

  // Sync travelling elevation hover point onto Leaflet map
  useEffect(() => {
    const instance = mapRef.current;
    if (!instance) return;
    if (!hoveredSample) {
      if (hoverMarkerRef.current) {
        instance.removeLayer(hoverMarkerRef.current);
        hoverMarkerRef.current = null;
      }
      return;
    }
    if (hoverMarkerRef.current) {
      hoverMarkerRef.current.setLatLng([hoveredSample.lat, hoveredSample.lng]);
    } else {
      hoverMarkerRef.current = L.circleMarker([hoveredSample.lat, hoveredSample.lng], {
        radius: 8,
        color: '#FAF7F0',
        weight: 3,
        fillColor: '#B68A5C',
        fillOpacity: 1,
        interactive: false,
      }).addTo(instance);
    }
  }, [hoveredSample]);

  // Invalidate Leaflet size on fullscreen toggle
  useEffect(() => {
    const instance = mapRef.current;
    if (!instance) return;
    const t = window.setTimeout(() => instance.invalidateSize(), 120);
    return () => window.clearTimeout(t);
  }, [isFullscreen]);

  const handleFitBounds = () => {
    const instance = mapRef.current;
    if (!instance) return;
    const pts = getActivePolylinePoints(map);
    if (pts.length >= 2) {
      const bounds = L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number]));
      instance.fitBounds(bounds, { padding: [46, 46], maxZoom: 14 });
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low ${
        isFullscreen ? 'h-[78vh]' : 'h-[400px] sm:h-[460px] lg:h-[520px]'
      }`}
    >
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Custom Zoom / Fit / Fullscreen Controls */}
      <div className="absolute right-3 top-3 z-[420] flex flex-col gap-1.5 bg-surface-container-lowest/95 border border-outline-variant rounded-md p-1 shadow-sm">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          aria-label="Zoom in map"
          title="Zoom in"
          className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            add
          </span>
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          aria-label="Zoom out map"
          title="Zoom out"
          className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            remove
          </span>
        </button>
        <button
          type="button"
          onClick={handleFitBounds}
          aria-label="Center route on map"
          title="Fit route to view"
          className="w-8 h-8 rounded flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            my_location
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

      {/* Subtle hint badge */}
      <div className="absolute left-3 top-3 z-[410] hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-container-lowest/92 border border-outline-variant text-label-sm font-body text-on-surface-variant shadow-xs pointer-events-none">
        <span className="material-symbols-outlined text-sm text-primary" aria-hidden="true">
          {layer === 'terrain' ? 'terrain' : 'touch_app'}
        </span>
        <span>{TILE_PROVIDERS[layer].label} • Click map for GPS coordinates</span>
      </div>

      {/* Offline / tile fallback notice */}
      {(!isOnline || tileWarning) && (
        <div className="absolute inset-x-3 bottom-10 z-[430] flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-container-lowest/96 border border-outline-variant px-3.5 py-2.5 shadow-md">
          <div className="flex items-center gap-2 text-body-sm font-body text-on-surface">
            <span className="material-symbols-outlined text-warning text-lg" aria-hidden="true">
              cloud_off
            </span>
            <span>
              {!isOnline
                ? 'Live map tiles require an internet connection.'
                : `Some ${TILE_PROVIDERS[layer].label} tiles could not load right now.`}
            </span>
          </div>
          <button
            type="button"
            onClick={onSwitchToIllustrated}
            className="px-3 py-1 rounded bg-primary text-on-primary font-body text-label-sm hover:bg-primary-container transition-colors cursor-pointer"
          >
            Switch to Illustrated View
          </button>
        </div>
      )}
    </div>
  );
}
