import { useEffect } from 'react';
import type { GalleryPhoto } from '../data/trailData';
import { TrailImage } from './TrailImage';

interface PhotoLightboxProps {
  photo: GalleryPhoto | null;
  onClose: () => void;
}

export function PhotoLightbox({ photo, onClose }: PhotoLightboxProps) {
  useEffect(() => {
    if (!photo) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [photo, onClose]);

  if (!photo) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.alt}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-deep-charcoal/85 flex items-center justify-center p-gutter-md md:p-gutter-xl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-4xl w-full rounded-lg overflow-hidden bg-surface-container-lowest border border-outline-variant"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close photo preview"
          className="absolute top-3 right-3 z-10 inline-flex items-center justify-center w-10 h-10 rounded-full bg-deep-charcoal/80 text-on-primary hover:bg-deep-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warm-cream cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl" aria-hidden="true">
            close
          </span>
        </button>
        <TrailImage
          src={photo.image}
          alt={photo.alt}
          fallbackLabel={photo.locationLabel}
          className="w-full max-h-[75vh] object-cover bg-deep-charcoal"
        />
        <div className="p-gutter-md md:p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-body text-title-md text-on-surface">{photo.caption}</p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {photo.handle} • {photo.locationLabel}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
