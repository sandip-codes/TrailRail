import type { WeatherConditionKind } from '../../services/weatherService';

interface WeatherIconProps {
  kind: WeatherConditionKind;
  isDay?: boolean;
  size?: number;
  className?: string;
}

export function WeatherIcon({
  kind,
  isDay = true,
  size = 44,
  className = '',
}: WeatherIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {kind === 'clear' && isDay && (
        <>
          <circle cx="24" cy="24" r="9.5" fill="#D99B38" />
          <g stroke="#D99B38" strokeWidth="2.4" strokeLinecap="round">
            <line x1="24" y1="6" x2="24" y2="10.5" />
            <line x1="24" y1="37.5" x2="24" y2="42" />
            <line x1="6" y1="24" x2="10.5" y2="24" />
            <line x1="37.5" y1="24" x2="42" y2="24" />
            <line x1="11.3" y1="11.3" x2="14.5" y2="14.5" />
            <line x1="33.5" y1="33.5" x2="36.7" y2="36.7" />
            <line x1="36.7" y1="11.3" x2="33.5" y2="14.5" />
            <line x1="14.5" y1="33.5" x2="11.3" y2="36.7" />
          </g>
        </>
      )}

      {kind === 'clear' && !isDay && (
        <path
          d="M31.5 29.8A11.5 11.5 0 0 1 18.2 12.5a11.5 11.5 0 1 0 13.3 17.3Z"
          fill="#B68A5C"
          stroke="#E7C99E"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      )}

      {kind === 'partly_cloudy' && (
        <>
          {isDay ? (
            <>
              <circle cx="18" cy="18" r="7" fill="#D99B38" />
              <g stroke="#D99B38" strokeWidth="2" strokeLinecap="round">
                <line x1="18" y1="6.5" x2="18" y2="9" />
                <line x1="6.5" y1="18" x2="9" y2="18" />
                <line x1="10" y1="10" x2="12" y2="12" />
                <line x1="26" y1="10" x2="24" y2="12" />
              </g>
            </>
          ) : (
            <path
              d="M22.5 20.5a6.8 6.8 0 0 1-7.8-10.2 7.2 7.2 0 1 0 7.8 10.2Z"
              fill="#B68A5C"
            />
          )}
          <path
            d="M16 35h18.5a6.5 6.5 0 0 0 1-12.9A8.5 8.5 0 0 0 19 20a6.5 6.5 0 0 0-3 15Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}

      {kind === 'cloudy' && (
        <>
          <path
            d="M17 25h17a5.5 5.5 0 0 0 .8-10.9A7.2 7.2 0 0 0 21 12.5a5.5 5.5 0 0 0-4 12.5Z"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.6"
          />
          <path
            d="M13 35h20.5a6.2 6.2 0 0 0 .9-12.3 8.2 8.2 0 0 0-15.6-2A6 6 0 0 0 13 35Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}

      {kind === 'fog' && (
        <>
          <path
            d="M13 27h21a5.5 5.5 0 0 0 .8-10.9 7.6 7.6 0 0 0-14.6-1.8A5.4 5.4 0 0 0 13 27Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <g stroke="currentColor" strokeOpacity="0.72" strokeWidth="2.2" strokeLinecap="round">
            <line x1="9" y1="32" x2="36" y2="32" />
            <line x1="13" y1="37" x2="39" y2="37" />
          </g>
        </>
      )}

      {(kind === 'drizzle' || kind === 'rain') && (
        <>
          <path
            d="M13 28h21a5.5 5.5 0 0 0 .8-10.9 7.8 7.8 0 0 0-14.9-2A5.5 5.5 0 0 0 13 28Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <g
            stroke="#3E7C9E"
            strokeWidth={kind === 'rain' ? '2.4' : '2'}
            strokeLinecap="round"
          >
            <line x1="17" y1="32" x2="15" y2={kind === 'rain' ? '39' : '36'} />
            <line x1="24" y1="32" x2="22" y2={kind === 'rain' ? '40.5' : '37'} />
            <line x1="31" y1="32" x2="29" y2={kind === 'rain' ? '39' : '36'} />
          </g>
        </>
      )}

      {kind === 'snow' && (
        <>
          <path
            d="M13 28h21a5.5 5.5 0 0 0 .8-10.9 7.8 7.8 0 0 0-14.9-2A5.5 5.5 0 0 0 13 28Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <g fill="#5B95B8">
            <circle cx="17" cy="34.5" r="2.1" />
            <circle cx="24" cy="38" r="2.1" />
            <circle cx="31" cy="34.5" r="2.1" />
          </g>
        </>
      )}

      {kind === 'thunderstorm' && (
        <>
          <path
            d="M13 27h21a5.5 5.5 0 0 0 .8-10.9 7.8 7.8 0 0 0-14.9-2A5.5 5.5 0 0 0 13 27Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M25.5 28L20.5 35.5h5L22.5 42l7-8.5h-4.5L25.5 28Z"
            fill="#D99B38"
            stroke="#A86919"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
