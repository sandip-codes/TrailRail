interface MakuMascotProps {
  className?: string;
  size?: number;
  withBadgeRing?: boolean;
}

export function MakuMascot({
  className = '',
  size = 40,
  withBadgeRing = false,
}: MakuMascotProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Backdrop alpine sky circle */}
      <circle
        cx="32"
        cy="32"
        r="30"
        fill="#244B36"
        stroke={withBadgeRing ? '#F6F2E9' : '#C09366'}
        strokeWidth={withBadgeRing ? '2.5' : '2'}
      />

      {/* Distant snow-capped peaks */}
      <path d="M8 43L20 26L28 36L38 22L54 43H8Z" fill="#35634A" />
      <path d="M38 22L44 30L40 31.5L38 28.5L35 31L33 28.5L38 22Z" fill="#F6F2E9" opacity="0.9" />
      <path d="M20 26L24 31L21 31.5L19.5 29.5L17.5 31L16.5 30L20 26Z" fill="#F6F2E9" opacity="0.85" />

      {/* Warm trail scarf / collar */}
      <path
        d="M17 50C19.5 44.5 25 42 32 42C39 42 44.5 44.5 47 50C43 56 37.5 59.5 32 59.5C26.5 59.5 21 56 17 50Z"
        fill="#4E3624"
      />
      <path
        d="M21 44.5C24.5 46.8 28.2 47.8 32 47.8C35.8 47.8 39.5 46.8 43 44.5C44.5 45.6 45.6 47.1 46.2 48.8C42.2 51.2 37.2 52.3 32 52.3C26.8 52.3 21.8 51.2 17.8 48.8C18.4 47.1 19.5 45.6 21 44.5Z"
        fill="#C09366"
      />
      <rect x="35" y="47.5" width="5.5" height="9" rx="2.5" fill="#B68A5C" />

      {/* Friendly companion face */}
      <circle cx="32" cy="34.5" r="12.5" fill="#F6F2E9" />

      {/* Forest-green knit trekker beanie */}
      <path
        d="M19.5 30.5C19.5 22.8 25.1 17 32 17C38.9 17 44.5 22.8 44.5 30.5H19.5Z"
        fill="#1B3B2B"
      />
      {/* Beanie ribbed cuff */}
      <rect x="18.2" y="28.2" width="27.6" height="4.8" rx="2.4" fill="#2D6245" />

      {/* Headlamp / alpine compass badge on beanie */}
      <circle cx="32" cy="24.2" r="3.2" fill="#C09366" />
      <circle cx="32" cy="24.2" r="1.7" fill="#FDFBF7" />

      {/* Warm rosy cheeks & welcoming expression */}
      <circle cx="25.3" cy="37.6" r="1.8" fill="#D99B72" opacity="0.55" />
      <circle cx="38.7" cy="37.6" r="1.8" fill="#D99B72" opacity="0.55" />
      <circle cx="27.5" cy="35.2" r="1.6" fill="#2A2018" />
      <circle cx="36.5" cy="35.2" r="1.6" fill="#2A2018" />
      <circle cx="28" cy="34.7" r="0.5" fill="#FDFBF7" />
      <circle cx="37" cy="34.7" r="0.5" fill="#FDFBF7" />
      <path
        d="M28.6 39.2C29.6 40.7 31 41.2 32 41.2C33 41.2 34.4 40.7 35.4 39.2"
        stroke="#4E3624"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
