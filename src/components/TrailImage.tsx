import { useEffect, useState } from 'react';

interface TrailImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function TrailImage({ src, alt, className = '', fallbackLabel }: TrailImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-forest-green via-primary-container to-deep-charcoal text-warm-cream/85 p-4 text-center ${className}`}
      >
        <svg
          className="w-10 h-10 opacity-80"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 19L9.5 7L14 14L17 10L21 19H3Z" />
          <path d="M9.5 7L11.5 10.5" />
        </svg>
        {fallbackLabel && (
          <span className="font-headline text-label-lg text-warm-cream">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
