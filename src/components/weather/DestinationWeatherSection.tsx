import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DESTINATION_CLIMATE_PROFILES,
  type DestinationClimateProfile,
} from '../../data/climateData';
import type { DestinationId } from '../../data/trailData';
import type { TrailCheckpoint, TrailMapRecord } from '../../data/trailMapsData';
import {
  clearWeatherCache,
  fetchDestinationWeather,
  pickPrimaryWeatherCheckpoint,
  type DestinationWeatherBundle,
  type HourlyForecastPoint,
} from '../../services/weatherService';
import { trackFeatureEvent } from '../../services/analyticsService';
import { InteractiveTempChart } from './InteractiveTempChart';
import { WeatherIcon } from './WeatherIcon';

interface DestinationWeatherSectionProps {
  destinationId: DestinationId;
  destinationName: string;
  destinationState: string;
  seasonLabel: string;
  isCustomRoute?: boolean;
  mapRecord: TrailMapRecord;
}

type ForecastTab = 'today' | 'hourly' | 'daily';

const AUTO_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

function formatUvCategory(uv: number | null): string {
  if (uv === null) return 'Unavailable';
  if (uv < 3) return `${uv} · Low`;
  if (uv < 6) return `${uv} · Moderate`;
  if (uv < 8) return `${uv} · High`;
  if (uv < 11) return `${uv} · Very High`;
  return `${uv} · Extreme`;
}

function summarizeDayPart(
  hours: HourlyForecastPoint[],
  label: string,
  matchHours: number[],
): {
  label: string;
  point: HourlyForecastPoint | null;
} {
  const found =
    hours.find((h) => {
      const hh = Number(h.timeIso.split('T')[1]?.slice(0, 2));
      return matchHours.includes(hh);
    }) ?? null;
  return { label, point: found };
}

export function DestinationWeatherSection({
  destinationId,
  destinationName,
  destinationState,
  seasonLabel,
  isCustomRoute = false,
  mapRecord,
}: DestinationWeatherSectionProps) {
  const validCheckpoints = useMemo<TrailCheckpoint[]>(
    () => mapRecord.checkpoints.filter((cp) => Number.isFinite(cp.lat) && Number.isFinite(cp.lng)),
    [mapRecord.checkpoints],
  );

  const defaultCheckpoint = useMemo(
    () => pickPrimaryWeatherCheckpoint(validCheckpoints),
    [validCheckpoints],
  );

  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string>(
    () => defaultCheckpoint?.id ?? '',
  );
  const [forecastTab, setForecastTab] = useState<ForecastTab>('today');
  const [weather, setWeather] = useState<DestinationWeatherBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  // Sync default checkpoint whenever user switches destination route
  useEffect(() => {
    setSelectedCheckpointId(defaultCheckpoint?.id ?? '');
    setForecastTab('today');
    setWeather(null);
    setError(null);
  }, [mapRecord.routeId, defaultCheckpoint?.id]);

  const activeCheckpoint = useMemo(
    () =>
      validCheckpoints.find((cp) => cp.id === selectedCheckpointId) ??
      defaultCheckpoint ??
      null,
    [validCheckpoints, selectedCheckpointId, defaultCheckpoint],
  );

  const loadWeather = useCallback(
    async (forceRefresh = false) => {
      if (!activeCheckpoint) {
        setWeather(null);
        setError('Geographical coordinates are unavailable for this trail location.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        clearWeatherCache();
        setWeather(null);
        setError('You are offline. Live weather updates are unavailable until reconnected.');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const bundle = await fetchDestinationWeather({
          lat: activeCheckpoint.lat,
          lng: activeCheckpoint.lng,
          targetElevationM: activeCheckpoint.elevationM ?? null,
          forceRefresh,
        });
        setWeather(bundle);
        trackFeatureEvent('weather_section_view', {
          destId: destinationId,
          route: 'destination',
          cooldownMs: 20_000,
        });
      } catch (err) {
        setWeather(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Live weather data is temporarily unavailable.',
        );
      } finally {
        setLoading(false);
      }
    },
    [activeCheckpoint],
  );

  // Listen to live connectivity changes so offline state clears stale live readings
  useEffect(() => {
    const onOffline = () => {
      setIsOnline(false);
      clearWeatherCache();
      setWeather(null);
      setError('You are offline. Live weather updates are unavailable until reconnected.');
    };
    const onOnline = () => {
      setIsOnline(true);
      void loadWeather(true);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [loadWeather]);

  // Initial auto-fetch + periodic 10-minute background refresh
  useEffect(() => {
    void loadWeather(false);
    const timer = window.setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void loadWeather(true);
      }
    }, AUTO_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [loadWeather]);

  const climateProfile: DestinationClimateProfile | null = !isCustomRoute
    ? DESTINATION_CLIMATE_PROFILES[destinationId] ?? null
    : null;

  const todaySlices = useMemo(() => {
    if (!weather) return [];
    const list = weather.hourlyAll.slice(0, 24);
    return [
      summarizeDayPart(list, 'Morning (8 AM)', [8, 9, 7]),
      summarizeDayPart(list, 'Afternoon (1 PM)', [13, 14, 12]),
      summarizeDayPart(list, 'Evening (6 PM)', [18, 17, 19]),
      summarizeDayPart(list, 'Night (11 PM)', [23, 22, 0]),
    ];
  }, [weather]);

  const weekTempBounds = useMemo(() => {
    if (!weather || weather.daily.length === 0) return { min: 0, span: 1 };
    const min = Math.min(...weather.daily.map((d) => d.tempMinC));
    const max = Math.max(...weather.daily.map((d) => d.tempMaxC));
    return { min, span: Math.max(2, max - min) };
  }, [weather]);

  return (
    <section
      id="live-weather"
      aria-labelledby="weather-section-heading"
      className="bg-surface-container-low/65 border-t border-outline-variant py-section"
    >
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-xl">
        {/* Section Header + Coordinate Point Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs max-w-3xl">
            <span className="font-body text-label-sm text-primary uppercase tracking-wider">
              Live Meteorological Conditions &amp; Climate Guide
            </span>
            <h2
              id="weather-section-heading"
              className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance"
            >
              Live Weather for {destinationName}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              Coordinate-specific atmospheric forecast for{' '}
              <span className="text-on-surface font-medium">
                {activeCheckpoint?.name ?? destinationName}
              </span>{' '}
              in {destinationState}. Switch between trailheads, campsites, and summits below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadWeather(true)}
              disabled={loading || !isOnline || !activeCheckpoint}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-surface-container-lowest border border-outline-variant hover:border-primary text-on-surface font-body text-label-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-lg ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
              <span>{loading ? 'Updating…' : 'Refresh Weather'}</span>
            </button>
          </div>
        </div>

        {/* Route Checkpoint / Campsite Weather Selector */}
        {validCheckpoints.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-on-surface-variant">
              <span>Check weather at specific route point or campsite:</span>
              {activeCheckpoint && (
                <span className="font-mono tabular-nums">
                  Coords: {activeCheckpoint.lat.toFixed(4)}° N, {activeCheckpoint.lng.toFixed(4)}° E
                  {typeof activeCheckpoint.elevationM === 'number'
                    ? ` · Checkpoint Alt: ~${activeCheckpoint.elevationM.toLocaleString('en-IN')} m`
                    : ''}
                </span>
              )}
            </div>
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Select route checkpoint for weather"
            >
              {validCheckpoints.map((cp) => {
                const selected = cp.id === activeCheckpoint?.id;
                return (
                  <button
                    key={cp.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedCheckpointId(cp.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-md border font-body text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                    }`}
                  >
                    <span>{cp.name}</span>
                    {typeof cp.elevationM === 'number' && (
                      <span className={`ml-1.5 font-mono tabular-nums ${selected ? 'opacity-90' : 'text-on-surface-variant'}`}>
                        {cp.elevationM.toLocaleString('en-IN')}m
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Loading / Error / Unavailable State */}
        {loading && !weather && (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl flex items-center gap-4">
            <span className="material-symbols-outlined text-3xl text-primary animate-spin" aria-hidden="true">
              progress_activity
            </span>
            <div>
              <p className="font-headline text-title-md text-on-surface">
                Fetching live coordinate forecast…
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Querying Open-Meteo for {activeCheckpoint?.name ?? destinationName} (
                {activeCheckpoint ? `${activeCheckpoint.lat.toFixed(3)}, ${activeCheckpoint.lng.toFixed(3)}` : '—'}).
              </p>
            </div>
          </div>
        )}

        {error && !weather && (
          <div
            role="status"
            className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <span
                className="material-symbols-outlined text-2xl text-warning shrink-0 mt-0.5"
                aria-hidden="true"
              >
                {isOnline ? 'cloud_off' : 'wifi_off'}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-headline text-title-md text-on-surface">
                  Live Weather Currently Unavailable
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">{error}</p>
                <p className="font-body text-label-sm text-on-surface-variant">
                  TrailMate never displays fabricated or stale offline forecasts as current weather.
                  Refer to the historical seasonal climate guide below while offline.
                </p>
              </div>
            </div>
            {isOnline && activeCheckpoint && (
              <button
                type="button"
                onClick={() => void loadWeather(true)}
                className="min-h-[44px] px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry Forecast
              </button>
            )}
          </div>
        )}

        {/* LIVE WEATHER DASHBOARD + FORECASTS + INSIGHTS */}
        {weather && (
          <>
            {/* Alert Banners (Threshold-Driven) */}
            {weather.insights.alerts.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="region" aria-label="Weather advisories">
                {weather.insights.alerts.map((alert) => {
                  const isSevere = alert.severity === 'warning';
                  return (
                    <div
                      key={alert.id}
                      className={`rounded-lg border p-gutter-md flex items-start gap-3 ${
                        isSevere
                          ? 'bg-[#A62626]/10 dark:bg-[#E06B6B]/14 border-[#A62626]/40 dark:border-[#E06B6B]/40'
                          : 'bg-[#B68A5C]/15 dark:bg-[#C09366]/16 border-[#B68A5C]/45 dark:border-[#C09366]/45'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-xl shrink-0 mt-0.5 ${
                          isSevere ? 'text-error' : 'text-warning'
                        }`}
                        aria-hidden="true"
                      >
                        {alert.icon}
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={`font-headline text-title-md ${
                            isSevere ? 'text-error' : 'text-warning'
                          }`}
                        >
                          {alert.title}
                        </span>
                        <p className="font-body text-body-sm text-on-surface">{alert.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Main Live Weather Dashboard */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
              {/* Primary Live Condition Panel */}
              <article className="lg:col-span-5 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col justify-between gap-gutter-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-headline text-title-md text-primary uppercase tracking-wide">
                      {activeCheckpoint?.name ?? destinationName}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {destinationState} · Model Grid ~{weather.modelElevationM.toLocaleString('en-IN')} m
                    </span>
                  </div>
                  <WeatherIcon
                    kind={weather.current.conditionKind}
                    isDay={weather.current.isDay}
                    size={56}
                    className="text-on-surface"
                  />
                </div>

                <div className="flex flex-wrap items-baseline gap-4 py-2 border-y border-outline-variant/60">
                  <span className="font-headline text-display-lg text-on-surface tabular-nums">
                    {Math.round(weather.current.temperatureC)}°C
                  </span>
                  <div className="flex flex-col">
                    <span className="font-headline text-headline-sm text-on-surface">
                      {weather.current.conditionLabel}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      Feels Like {Math.round(weather.current.apparentTemperatureC)}°C
                      {weather.daily[0]
                        ? ` · Low ${Math.round(weather.daily[0].tempMinC)}° / High ${Math.round(weather.daily[0].tempMaxC)}°`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-body-sm">
                  <div className="flex flex-col">
                    <span className="text-label-sm text-on-surface-variant">Sunrise / Sunset</span>
                    <span className="font-mono text-on-surface tabular-nums">
                      {weather.todaySunriseLabel} · {weather.todaySunsetLabel}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-label-sm text-on-surface-variant">Last Updated</span>
                    <span className="font-mono text-on-surface tabular-nums">
                      {weather.fetchedAtLocalLabel}
                    </span>
                  </div>
                </div>
              </article>

              {/* Atmospheric Metrics Grid */}
              <div className="lg:col-span-7 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg grid grid-cols-2 sm:grid-cols-3 gap-gutter-md">
                <div className="flex flex-col gap-1 p-3 rounded-md bg-surface-container-low/70">
                  <span className="font-body text-label-sm text-on-surface-variant">Humidity</span>
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {weather.current.humidityPct}%
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant">Relative moisture</span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-md bg-surface-container-low/70">
                  <span className="font-body text-label-sm text-on-surface-variant">Wind &amp; Direction</span>
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {Math.round(weather.current.windSpeedKmh)} km/h {weather.current.windDirectionCardinal}
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
                    {weather.current.windGustsKmh !== null
                      ? `Gusts up to ${Math.round(weather.current.windGustsKmh)} km/h`
                      : `${weather.current.windDirectionDeg}° bearing`}
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-md bg-surface-container-low/70">
                  <span className="font-body text-label-sm text-on-surface-variant">Visibility</span>
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {weather.current.visibilityKm !== null
                      ? `${weather.current.visibilityKm} km`
                      : 'Unavailable'}
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant">
                    {weather.current.visibilityKm !== null && weather.current.visibilityKm < 4
                      ? 'Reduced ridge visibility'
                      : 'Surface horizontal range'}
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-md bg-surface-container-low/70">
                  <span className="font-body text-label-sm text-on-surface-variant">Pressure</span>
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {weather.current.pressureHpa} hPa
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Elevation-adjusted surface
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-md bg-surface-container-low/70">
                  <span className="font-body text-label-sm text-on-surface-variant">Cloud Coverage</span>
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {weather.current.cloudCoverPct}%
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant">Total sky fraction</span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-md bg-surface-container-low/70">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Precipitation &amp; UV
                  </span>
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {weather.current.precipitationMm.toFixed(1)} mm
                  </span>
                  <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
                    UV Index: {formatUvCategory(weather.current.uvIndex)}
                  </span>
                </div>
              </div>
            </div>

            {/* FORECAST MODULE (Today · Hourly · 7-Day + Interactive Chart) */}
            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-headline text-headline-md text-on-surface">
                    Weather Forecast
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Local destination time ({weather.timezone} · {weather.timezoneAbbreviation})
                  </p>
                </div>

                <div
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant self-start sm:self-auto"
                  role="tablist"
                  aria-label="Weather forecast horizon"
                >
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: 'hourly', label: 'Hourly Forecast' },
                      { id: 'daily', label: 'Next 7 Days' },
                    ] as const
                  ).map((tab) => {
                    const active = forecastTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setForecastTab(tab.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-md font-body text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-primary text-on-primary shadow-xs'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {forecastTab === 'today' && (
                <div className="flex flex-col gap-gutter-lg">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {todaySlices.map((slot) => (
                      <div
                        key={slot.label}
                        className="rounded-md bg-surface-container-low/70 border border-outline-variant/60 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-body text-label-sm text-on-surface-variant">
                            {slot.label}
                          </span>
                          <span className="font-mono text-title-md text-on-surface tabular-nums">
                            {slot.point ? `${Math.round(slot.point.temperatureC)}°C` : '—'}
                          </span>
                          <span className="font-body text-label-sm text-on-surface-variant truncate">
                            {slot.point?.conditionLabel ?? 'Unavailable'}
                          </span>
                        </div>
                        {slot.point && (
                          <WeatherIcon
                            kind={slot.point.conditionKind}
                            isDay={!slot.label.startsWith('Night')}
                            size={34}
                            className="text-on-surface"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <InteractiveTempChart
                    points={weather.hourlyNext24h}
                    timezoneAbbreviation={weather.timezoneAbbreviation}
                  />
                </div>
              )}

              {forecastTab === 'hourly' && (
                <div className="flex flex-col gap-gutter-md">
                  <InteractiveTempChart
                    points={weather.hourlyNext24h}
                    timezoneAbbreviation={weather.timezoneAbbreviation}
                  />

                  <div className="overflow-x-auto border border-outline-variant/70 rounded-md">
                    <table className="w-full text-left border-collapse min-w-[600px]">
                      <thead>
                        <tr className="bg-surface-container-low border-b border-outline-variant text-label-sm text-on-surface-variant">
                          <th className="py-2.5 px-3 font-medium">Time ({weather.timezoneAbbreviation})</th>
                          <th className="py-2.5 px-3 font-medium">Condition</th>
                          <th className="py-2.5 px-3 font-medium text-right">Temp</th>
                          <th className="py-2.5 px-3 font-medium text-right">Rain Prob</th>
                          <th className="py-2.5 px-3 font-medium text-right">Wind</th>
                          <th className="py-2.5 px-3 font-medium text-right">Precip</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/50 text-body-sm">
                        {weather.hourlyNext24h.map((hr) => (
                          <tr key={hr.timeIso} className="hover:bg-surface-container-low/50">
                            <td className="py-2.5 px-3 font-mono text-on-surface whitespace-nowrap tabular-nums">
                              {hr.dayLabel} · {hr.hourLabel}
                            </td>
                            <td className="py-2.5 px-3 text-on-surface">
                              <span className="inline-flex items-center gap-2">
                                <WeatherIcon kind={hr.conditionKind} size={22} className="text-on-surface" />
                                <span>{hr.conditionLabel}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right font-semibold text-on-surface tabular-nums">
                              {hr.temperatureC.toFixed(1)}°C
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right text-on-surface-variant tabular-nums">
                              {hr.precipitationProbPct !== null ? `${hr.precipitationProbPct}%` : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right text-on-surface-variant tabular-nums">
                              {Math.round(hr.windSpeedKmh)} km/h
                            </td>
                            <td className="py-2.5 px-3 font-mono text-right text-on-surface-variant tabular-nums">
                              {hr.snowfallCm > 0
                                ? `${hr.snowfallCm.toFixed(1)} cm snow`
                                : `${hr.precipitationMm.toFixed(1)} mm`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {forecastTab === 'daily' && (
                <div className="divide-y divide-outline-variant/60 border border-outline-variant/70 rounded-md overflow-hidden">
                  {weather.daily.map((day) => {
                    const leftPct = ((day.tempMinC - weekTempBounds.min) / weekTempBounds.span) * 100;
                    const widthPct = Math.max(
                      8,
                      ((day.tempMaxC - day.tempMinC) / weekTempBounds.span) * 100,
                    );
                    return (
                      <div
                        key={day.dateIso}
                        className="p-3 sm:px-4 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-3 bg-surface-container-lowest hover:bg-surface-container-low/50"
                      >
                        <div className="sm:col-span-3 flex items-center justify-between sm:justify-start gap-3">
                          <div>
                            <span className="font-headline text-title-md text-on-surface block">
                              {day.dayLabel}
                            </span>
                            <span className="font-mono text-label-sm text-on-surface-variant">
                              {day.shortDateLabel}
                            </span>
                          </div>
                        </div>

                        <div className="sm:col-span-3 flex items-center gap-2.5">
                          <WeatherIcon kind={day.conditionKind} size={28} className="text-on-surface" />
                          <span className="font-body text-body-sm text-on-surface">
                            {day.conditionLabel}
                          </span>
                        </div>

                        <div className="sm:col-span-3 flex items-center gap-2.5 tabular-nums">
                          <span className="font-mono text-body-sm text-on-surface-variant w-10 text-right">
                            {Math.round(day.tempMinC)}°
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-surface-container relative overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 rounded-full bg-secondary"
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-body-sm font-semibold text-on-surface w-10">
                            {Math.round(day.tempMaxC)}°
                          </span>
                        </div>

                        <div className="sm:col-span-3 flex flex-wrap items-center justify-between sm:justify-end gap-3 font-mono text-label-sm text-on-surface-variant tabular-nums">
                          <span>
                            Rain: {day.precipProbMaxPct !== null ? `${day.precipProbMaxPct}%` : '—'}
                            {day.snowfallSumCm > 0 ? ` · ${day.snowfallSumCm.toFixed(1)}cm snow` : ''}
                          </span>
                          <span>
                            Wind: {Math.round(day.windSpeedMaxKmh)} km/h {day.windDirectionCardinal}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            {/* MOUNTAIN & TREKKING WEATHER INSIGHTS */}
            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1">
                <h3 className="font-headline text-headline-md text-on-surface">
                  Mountain &amp; Trekking Weather Insights
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Forecast conditions translated into mountain preparation metrics for{' '}
                  {activeCheckpoint?.name ?? destinationName}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Daytime vs Nighttime Temps (Next 24h)
                  </span>
                  <span className="font-mono text-title-md text-on-surface tabular-nums">
                    Day:{' '}
                    {weather.insights.daytimeTempRangeC
                      ? `${weather.insights.daytimeTempRangeC.min}° to ${weather.insights.daytimeTempRangeC.max}°C`
                      : '—'}
                  </span>
                  <span className="font-mono text-body-sm text-on-surface-variant tabular-nums">
                    Night:{' '}
                    {weather.insights.nighttimeTempRangeC
                      ? `${weather.insights.nighttimeTempRangeC.min}° to ${weather.insights.nighttimeTempRangeC.max}°C`
                      : '—'}
                  </span>
                </div>

                <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Rainfall &amp; Snowfall Outlook (24h)
                  </span>
                  <span className="font-mono text-title-md text-on-surface tabular-nums">
                    Rain Chance:{' '}
                    {weather.insights.next24hRainProbMaxPct !== null
                      ? `${weather.insights.next24hRainProbMaxPct}%`
                      : 'Unavailable'}
                  </span>
                  <span className="font-mono text-body-sm text-on-surface-variant tabular-nums">
                    Snowfall:{' '}
                    {weather.insights.next24hSnowfallCm > 0
                      ? `~${weather.insights.next24hSnowfallCm} cm expected`
                      : weather.insights.hasSnowfallRisk24h
                        ? 'Snow showers indicated'
                        : '0 cm forecast'}
                  </span>
                </div>

                <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Wind &amp; Thunderstorm Risk (24h)
                  </span>
                  <span className="font-mono text-title-md text-on-surface tabular-nums">
                    Max Wind: {weather.insights.next24hWindMaxKmh} km/h
                    {weather.insights.next24hGustMaxKmh !== null
                      ? ` (Gusts ${weather.insights.next24hGustMaxKmh})`
                      : ''}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Thunderstorms:{' '}
                    {weather.insights.hasThunderstormRisk24h
                      ? 'Convective storm activity indicated in forecast'
                      : 'No thunderstorm codes in next 24h'}
                  </span>
                </div>
              </div>

              {/* Elevation Temperature Comparison */}
              <div className="rounded-md border border-outline-variant/80 p-gutter-md flex flex-col gap-1.5">
                <span className="font-headline text-title-md text-on-surface">
                  Elevation Difference &amp; Temperature Note
                </span>
                {weather.insights.targetElevationM !== null &&
                weather.insights.elevationAdjustedTempC !== null ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Open-Meteo samples terrain at a{' '}
                    <span className="font-mono text-on-surface tabular-nums">
                      {weather.insights.modelElevationM.toLocaleString('en-IN')} m
                    </span>{' '}
                    grid elevation, whereas{' '}
                    <span className="text-on-surface font-medium">{activeCheckpoint?.name}</span>{' '}
                    sits around{' '}
                    <span className="font-mono text-on-surface tabular-nums">
                      {weather.insights.targetElevationM.toLocaleString('en-IN')} m
                    </span>{' '}
                    ({weather.insights.elevationDiffM !== null && weather.insights.elevationDiffM >= 0 ? '+' : ''}
                    {weather.insights.elevationDiffM} m difference). Using the standard ~6.5°C per
                    1,000 m atmospheric lapse rate, ambient air temperature at exact checkpoint
                    elevation estimates around{' '}
                    <span className="font-mono font-semibold text-primary tabular-nums">
                      {weather.insights.elevationAdjustedTempC}°C
                    </span>{' '}
                    before windchill.
                  </p>
                ) : (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Open-Meteo grid cell elevation for these coordinates is{' '}
                    <span className="font-mono text-on-surface tabular-nums">
                      {weather.modelElevationM.toLocaleString('en-IN')} m
                    </span>
                    . Temperatures generally cool by roughly 6.5°C for every 1,000 m gained along
                    steep ridgelines.
                  </p>
                )}
              </div>

              {/* Precautions */}
              <div className="flex flex-col gap-2">
                <span className="font-headline text-title-md text-on-surface">
                  Recommended Precautions
                </span>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {weather.insights.precautions.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 font-body text-body-sm text-on-surface-variant"
                    >
                      <span
                        className="material-symbols-outlined text-primary text-base mt-0.5 shrink-0"
                        aria-hidden="true"
                      >
                        shield
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </>
        )}

        {/* BEST TIME TO VISIT (Historical Climate Reference — Separate from Live Forecast) */}
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div>
              <span className="font-body text-label-sm text-secondary uppercase tracking-wider">
                Historical Seasonal Climate Reference
              </span>
              <h3 className="font-headline text-headline-md text-on-surface">
                Best Time to Visit {destinationName}
              </h3>
            </div>
            <span className="font-mono text-label-sm text-on-surface-variant">
              Typical Window: {climateProfile ? climateProfile.recommendedMonths : seasonLabel}
            </span>
          </div>

          {climateProfile ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Recommended Months
                  </span>
                  <p className="font-body text-body-md font-medium text-on-surface">
                    {climateProfile.recommendedMonths}
                  </p>
                  <span className="font-body text-label-sm text-on-surface-variant pt-1">
                    Caution / Closed: {climateProfile.avoidMonths}
                  </span>
                </div>

                <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Typical Seasonal Temperatures
                  </span>
                  <p className="font-body text-body-sm text-on-surface">
                    {climateProfile.typicalTempSummary}
                  </p>
                </div>

                <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Rainfall &amp; Snow Pattern
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {climateProfile.rainfallPattern}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {climateProfile.seasons.map((band) => (
                  <div
                    key={band.season}
                    className="rounded-md border border-outline-variant/80 p-3.5 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-title-md text-on-surface">
                        {band.season}
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant">
                        {band.months}
                      </span>
                    </div>
                    <span className="font-body text-label-sm font-medium text-primary">
                      {band.suitability}
                    </span>
                    <span className="font-mono text-label-sm text-on-surface tabular-nums">
                      Day {band.dayTempC} · Night {band.nightTempC}
                    </span>
                    <p className="font-body text-body-sm text-on-surface-variant">{band.summary}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg pt-1">
                <div className="flex flex-col gap-2">
                  <h4 className="font-headline text-title-md text-on-surface">
                    Seasonal Highlights
                  </h4>
                  <ul className="flex flex-col gap-1.5 text-body-sm text-on-surface-variant">
                    {climateProfile.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          className="material-symbols-outlined text-primary text-base mt-0.5 shrink-0"
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-2">
                  <h4 className="font-headline text-title-md text-on-surface">
                    Common Weather-Related Difficulties
                  </h4>
                  <ul className="flex flex-col gap-1.5 text-body-sm text-on-surface-variant">
                    {climateProfile.weatherDifficulties.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          className="material-symbols-outlined text-warning text-base mt-0.5 shrink-0"
                          aria-hidden="true"
                        >
                          warning
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-md bg-surface-container-low/70 p-gutter-md flex flex-col gap-2">
              <p className="font-body text-body-sm text-on-surface-variant">
                Listed seasonal accessibility for this custom route:{' '}
                <span className="text-on-surface font-medium">{seasonLabel}</span>.
              </p>
              {mapRecord.weatherConsiderations.length > 0 && (
                <ul className="flex flex-col gap-1 text-body-sm text-on-surface-variant">
                  {mapRecord.weatherConsiderations.map((note) => (
                    <li key={note}>• {note}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Data Attribution & Mountain Limitation Notice */}
          <footer className="pt-3 border-t border-outline-variant/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-label-sm text-on-surface-variant">
            <p className="max-w-3xl">
              Mountain Forecast Note: Numerical weather models sample regional grid cells and cannot
              capture every localized ridge gust, micro-valley storm, or avalanche risk. Always
              confirm conditions at forest checkposts and with licensed local guides before ascent.
            </p>
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline whitespace-nowrap shrink-0"
            >
              Weather data by Open-Meteo.com (CC BY 4.0)
            </a>
          </footer>
        </article>
      </div>
    </section>
  );
}
