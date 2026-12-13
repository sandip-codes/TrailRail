import type { RouteName } from '../../data/trailData';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

interface OfflineBannerProps {
  onNavigate: (route: RouteName, sectionId?: string) => void;
}

export function OfflineBanner({ onNavigate }: OfflineBannerProps) {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-warning/15 border-b border-warning/40 text-on-surface px-gutter-md py-2.5"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-body text-body-sm">
        <div className="flex items-start sm:items-center gap-2">
          <span
            className="material-symbols-outlined text-lg text-warning shrink-0 mt-0.5 sm:mt-0"
            aria-hidden="true"
          >
            cloud_off
          </span>
          <span>
            <strong>Offline Mode:</strong> Using cached trail guides, saved maps, and local
            checklist progress. Live weather &amp; trail advisories are paused until you reconnect.
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('checklist')}
            className="px-2.5 py-1 rounded-md bg-primary text-on-primary font-label text-label-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Open Checklist
          </button>
          <button
            type="button"
            onClick={() => onNavigate('destination', 'trail-maps')}
            className="px-2.5 py-1 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm hover:border-primary transition-colors cursor-pointer"
          >
            Cached Maps
          </button>
        </div>
      </div>
    </div>
  );
}
