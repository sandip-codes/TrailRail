import type { TrailMapRecord } from '../data/trailMapsData';

export const OFFLINE_MAPS_STORAGE_KEY = 'trailrail_offline_maps_v1';

export interface OfflineSavedMap {
  routeId: string;
  destinationId: string;
  name: string;
  state: string;
  savedAtIso: string;
  savedAtLabel: string;
  lastVerifiedDate: string;
  sizeBytes: number;
  record: TrailMapRecord;
  geoJson: string;
  illustratedSvg: string;
}

function readMapStore(): Record<string, OfflineSavedMap> {
  try {
    const raw = localStorage.getItem(OFFLINE_MAPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, OfflineSavedMap>;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function writeMapStore(store: Record<string, OfflineSavedMap>): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(OFFLINE_MAPS_STORAGE_KEY, JSON.stringify(store));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Browser offline storage is full. Remove an older saved map package and try saving again.',
    };
  }
}

export function loadOfflineMaps(): OfflineSavedMap[] {
  const store = readMapStore();
  return Object.values(store).sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
}

export function getOfflineMap(destinationOrRouteId: string): OfflineSavedMap | null {
  const store = readMapStore();
  if (store[destinationOrRouteId]) return store[destinationOrRouteId];
  return (
    Object.values(store).find((entry) => entry.destinationId === destinationOrRouteId) ?? null
  );
}

export function saveOfflineMapPackage(
  record: TrailMapRecord,
  geoJson: string,
  illustratedSvg: string,
): { ok: boolean; saved?: OfflineSavedMap; error?: string } {
  const store = readMapStore();
  const now = new Date();
  const entry: OfflineSavedMap = {
    routeId: record.routeId,
    destinationId: record.destinationId,
    name: record.name,
    state: record.state,
    savedAtIso: now.toISOString(),
    savedAtLabel: now.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    lastVerifiedDate: record.lastVerifiedDate,
    sizeBytes: 0,
    record: {
      ...record,
      // Avoid duplicating huge custom raster data URLs twice in localStorage if unnecessary
      checkpoints: record.checkpoints.map((cp) => ({ ...cp })),
    },
    geoJson,
    illustratedSvg,
  };
  entry.sizeBytes = new Blob([JSON.stringify(entry)]).size;
  store[record.routeId] = entry;
  const result = writeMapStore(store);
  if (!result.ok) return result;
  return { ok: true, saved: entry };
}

export function removeOfflineMapPackage(routeId: string): OfflineSavedMap[] {
  const store = readMapStore();
  delete store[routeId];
  writeMapStore(store);
  return Object.values(store).sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
}

export function clearAllOfflineMapPackages(): void {
  try {
    localStorage.removeItem(OFFLINE_MAPS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
