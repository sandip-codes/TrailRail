import type { TrailCheckpoint } from '../data/trailMapsData';

export type WeatherConditionKind =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunderstorm';

export type WeatherAlertSeverity = 'caution' | 'warning';

export interface WeatherAlertBanner {
  id: string;
  title: string;
  severity: WeatherAlertSeverity;
  detail: string;
  icon: string;
}

export interface CurrentWeatherData {
  timeIso: string;
  temperatureC: number;
  apparentTemperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windDirectionCardinal: string;
  windGustsKmh: number | null;
  pressureHpa: number;
  visibilityKm: number | null;
  cloudCoverPct: number;
  precipitationMm: number;
  rainMm: number;
  snowfallCm: number;
  uvIndex: number | null;
  weatherCode: number;
  conditionLabel: string;
  conditionKind: WeatherConditionKind;
  isDay: boolean;
}

export interface HourlyForecastPoint {
  timeIso: string;
  hourLabel: string;
  dayLabel: string;
  temperatureC: number;
  apparentTemperatureC: number | null;
  humidityPct: number | null;
  precipitationProbPct: number | null;
  precipitationMm: number;
  rainMm: number;
  snowfallCm: number;
  visibilityKm: number | null;
  windSpeedKmh: number;
  windDirectionDeg: number | null;
  windGustsKmh: number | null;
  uvIndex: number | null;
  weatherCode: number;
  conditionLabel: string;
  conditionKind: WeatherConditionKind;
}

export interface DailyForecastPoint {
  dateIso: string;
  dayLabel: string;
  shortDateLabel: string;
  weatherCode: number;
  conditionLabel: string;
  conditionKind: WeatherConditionKind;
  tempMinC: number;
  tempMaxC: number;
  sunriseIso: string;
  sunsetIso: string;
  sunriseLabel: string;
  sunsetLabel: string;
  uvIndexMax: number | null;
  precipitationSumMm: number;
  rainSumMm: number;
  snowfallSumCm: number;
  precipProbMaxPct: number | null;
  windSpeedMaxKmh: number;
  windGustsMaxKmh: number | null;
  windDirectionDeg: number | null;
  windDirectionCardinal: string;
}

export interface MountainInsightsData {
  daytimeTempRangeC: { min: number; max: number } | null;
  nighttimeTempRangeC: { min: number; max: number } | null;
  next24hRainProbMaxPct: number | null;
  next24hSnowfallCm: number;
  next24hWindMaxKmh: number;
  next24hGustMaxKmh: number | null;
  hasThunderstormRisk24h: boolean;
  hasSnowfallRisk24h: boolean;
  modelElevationM: number;
  targetElevationM: number | null;
  elevationDiffM: number | null;
  /** Standard ~6.5°C per 1,000 m atmospheric lapse-rate adjustment estimate */
  elevationAdjustedTempC: number | null;
  precautions: string[];
  alerts: WeatherAlertBanner[];
}

export interface DestinationWeatherBundle {
  provider: 'Open-Meteo';
  fetchedAtIso: string;
  fetchedAtLocalLabel: string;
  requestedLat: number;
  requestedLng: number;
  gridLat: number;
  gridLng: number;
  modelElevationM: number;
  targetElevationM: number | null;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  current: CurrentWeatherData;
  todaySunriseLabel: string;
  todaySunsetLabel: string;
  hourlyNext24h: HourlyForecastPoint[];
  hourlyAll: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
  insights: MountainInsightsData;
}

interface CacheEntry {
  expiresAt: number;
  data: DestinationWeatherBundle;
}

const LIVE_CACHE_TTL_MS = 8 * 60 * 1000;
const weatherCache = new Map<string, CacheEntry>();

export function clearWeatherCache(): void {
  weatherCache.clear();
}

export function decodeWmoWeatherCode(code: number): {
  label: string;
  kind: WeatherConditionKind;
} {
  if (code === 0) return { label: 'Clear Sky', kind: 'clear' };
  if (code === 1) return { label: 'Mainly Clear', kind: 'partly_cloudy' };
  if (code === 2) return { label: 'Partly Cloudy', kind: 'partly_cloudy' };
  if (code === 3) return { label: 'Overcast', kind: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Fog / Mountain Mist', kind: 'fog' };
  if (code === 51 || code === 53 || code === 55) return { label: 'Drizzle', kind: 'drizzle' };
  if (code === 56 || code === 57) return { label: 'Freezing Drizzle', kind: 'drizzle' };
  if (code === 61 || code === 63) return { label: 'Rain', kind: 'rain' };
  if (code === 65) return { label: 'Heavy Rain', kind: 'rain' };
  if (code === 66 || code === 67) return { label: 'Freezing Rain', kind: 'rain' };
  if (code === 71 || code === 73 || code === 75 || code === 77) {
    return { label: code === 75 ? 'Heavy Snowfall' : 'Snowfall', kind: 'snow' };
  }
  if (code === 80 || code === 81 || code === 82) {
    return { label: code === 82 ? 'Violent Rain Showers' : 'Rain Showers', kind: 'rain' };
  }
  if (code === 85 || code === 86) return { label: 'Snow Showers', kind: 'snow' };
  if (code === 95 || code === 96 || code === 99) {
    return { label: 'Thunderstorm', kind: 'thunderstorm' };
  }
  return { label: 'Variable Clouds', kind: 'cloudy' };
}

export function degToCardinal(deg: number | null | undefined): string {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return '—';
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const idx = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
  return dirs[idx];
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Format "2026-12-13T16:45" cleanly in destination local wall-clock time without browser TZ shift. */
export function formatLocalTimePart(isoLocal: string | undefined): string {
  if (!isoLocal || !isoLocal.includes('T')) return '—';
  const timePart = isoLocal.split('T')[1]?.slice(0, 5);
  if (!timePart) return '—';
  const [hhRaw, mmRaw] = timePart.split(':');
  const hh = Number(hhRaw);
  const mm = Number(mmRaw);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return timePart;
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

export function formatLocalDateParts(dateStr: string): { dayLabel: string; shortDateLabel: string } {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { dayLabel: dateStr, shortDateLabel: dateStr };
  }
  const [y, m, d] = parts;
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const weekday = SHORT_WEEKDAYS[utcDate.getUTCDay()] ?? '';
  const month = SHORT_MONTHS[m - 1] ?? '';
  return {
    dayLabel: weekday,
    shortDateLabel: `${d} ${month}`,
  };
}

function formatDestinationClockFromOffset(date: Date, utcOffsetSeconds: number): string {
  const shifted = new Date(date.getTime() + utcOffsetSeconds * 1000);
  const d = shifted.getUTCDate();
  const month = SHORT_MONTHS[shifted.getUTCMonth()] ?? '';
  const hh = shifted.getUTCHours();
  const mm = shifted.getUTCMinutes();
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${d} ${month}, ${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

/** Picks the primary weather checkpoint (usually destination summit/viewpoint or highest point). */
export function pickPrimaryWeatherCheckpoint(checkpoints: TrailCheckpoint[]): TrailCheckpoint | null {
  const valid = checkpoints.filter((cp) => Number.isFinite(cp.lat) && Number.isFinite(cp.lng));
  if (valid.length === 0) return null;
  const destination = valid.find((cp) => cp.kind === 'destination');
  if (destination) return destination;
  const viewpoint = valid.find((cp) => cp.kind === 'viewpoint');
  if (viewpoint) return viewpoint;
  return valid[valid.length - 1];
}

function buildInsightsAndAlerts(params: {
  current: CurrentWeatherData;
  hourlyNext24h: HourlyForecastPoint[];
  daily0: DailyForecastPoint | undefined;
  modelElevationM: number;
  targetElevationM: number | null;
}): MountainInsightsData {
  const { current, hourlyNext24h, daily0, modelElevationM, targetElevationM } = params;

  const daytimeHours = hourlyNext24h.filter((h) => {
    const hour = Number(h.timeIso.split('T')[1]?.slice(0, 2));
    return Number.isFinite(hour) && hour >= 8 && hour <= 17;
  });
  const nighttimeHours = hourlyNext24h.filter((h) => {
    const hour = Number(h.timeIso.split('T')[1]?.slice(0, 2));
    return Number.isFinite(hour) && (hour >= 19 || hour <= 5);
  });

  const daytimeTempRangeC =
    daytimeHours.length > 0
      ? {
          min: Math.round(Math.min(...daytimeHours.map((h) => h.temperatureC))),
          max: Math.round(Math.max(...daytimeHours.map((h) => h.temperatureC))),
        }
      : daily0
        ? { min: Math.round((daily0.tempMinC + daily0.tempMaxC) / 2), max: Math.round(daily0.tempMaxC) }
        : null;

  const nighttimeTempRangeC =
    nighttimeHours.length > 0
      ? {
          min: Math.round(Math.min(...nighttimeHours.map((h) => h.temperatureC))),
          max: Math.round(Math.max(...nighttimeHours.map((h) => h.temperatureC))),
        }
      : daily0
        ? { min: Math.round(daily0.tempMinC), max: Math.round((daily0.tempMinC + daily0.tempMaxC) / 2) }
        : null;

  const probs = hourlyNext24h
    .map((h) => h.precipitationProbPct)
    .filter((v): v is number => typeof v === 'number');
  const next24hRainProbMaxPct = probs.length > 0 ? Math.max(...probs) : daily0?.precipProbMaxPct ?? null;

  const next24hSnowfallCm = Number(
    hourlyNext24h.reduce((sum, h) => sum + (h.snowfallCm || 0), 0).toFixed(1),
  );
  const next24hRainMm = Number(
    hourlyNext24h.reduce((sum, h) => sum + (h.precipitationMm || 0), 0).toFixed(1),
  );

  const windSpeeds = hourlyNext24h.map((h) => h.windSpeedKmh);
  const windGusts = hourlyNext24h
    .map((h) => h.windGustsKmh)
    .filter((v): v is number => typeof v === 'number');
  const next24hWindMaxKmh = windSpeeds.length > 0 ? Math.round(Math.max(...windSpeeds)) : Math.round(current.windSpeedKmh);
  const next24hGustMaxKmh =
    windGusts.length > 0 ? Math.round(Math.max(...windGusts)) : current.windGustsKmh !== null ? Math.round(current.windGustsKmh) : null;

  const hasThunderstormRisk24h =
    current.conditionKind === 'thunderstorm' ||
    hourlyNext24h.some((h) => h.conditionKind === 'thunderstorm');

  const hasSnowfallRisk24h =
    current.conditionKind === 'snow' ||
    current.snowfallCm >= 0.2 ||
    next24hSnowfallCm >= 0.5 ||
    hourlyNext24h.some((h) => h.conditionKind === 'snow');

  const elevationDiffM =
    targetElevationM !== null && Number.isFinite(targetElevationM)
      ? Math.round(targetElevationM - modelElevationM)
      : null;

  const elevationAdjustedTempC =
    elevationDiffM !== null
      ? Number((current.temperatureC - (elevationDiffM / 1000) * 6.5).toFixed(1))
      : null;

  const alerts: WeatherAlertBanner[] = [];

  if (hasThunderstormRisk24h) {
    alerts.push({
      id: 'thunderstorm-warning',
      title: 'Thunderstorm Warning',
      severity: 'warning',
      icon: 'thunderstorm',
      detail:
        'Convective storm activity is forecast within the next 24 hours. Avoid exposed ridges and high passes during electrical storms.',
    });
  }

  if (
    current.windSpeedKmh >= 35 ||
    next24hWindMaxKmh >= 35 ||
    (current.windGustsKmh ?? 0) >= 50 ||
    (next24hGustMaxKmh ?? 0) >= 50
  ) {
    alerts.push({
      id: 'strong-wind-alert',
      title: 'Strong Wind Alert',
      severity: 'warning',
      icon: 'air',
      detail: `Sustained winds up to ${next24hWindMaxKmh} km/h${
        next24hGustMaxKmh ? ` (gusts to ${next24hGustMaxKmh} km/h)` : ''
      } forecast. Exposed ridges experience higher windchill and tent-pitching difficulty.`,
    });
  }

  if (
    current.precipitationMm >= 7.5 ||
    next24hRainMm >= 20 ||
    hourlyNext24h.some((h) => h.precipitationMm >= 7.5)
  ) {
    alerts.push({
      id: 'heavy-rainfall-alert',
      title: 'Heavy Rainfall Alert',
      severity: 'warning',
      icon: 'rainy_heavy',
      detail: `Forecast shows ~${next24hRainMm} mm precipitation over 24 hours. Watch for slippery trails, rising stream crossings, and landslide advisories.`,
    });
  }

  if (hasSnowfallRisk24h) {
    alerts.push({
      id: 'snowfall-alert',
      title: 'Snowfall Alert',
      severity: 'caution',
      icon: 'ac_unit',
      detail:
        next24hSnowfallCm > 0
          ? `Approx. ${next24hSnowfallCm} cm of snowfall forecast over the next 24 hours. Carry traction gear (microspikes/gaiters) and verify trail conditions locally.`
          : 'Snow showers are indicated in the forecast period. Expect cold wet surfaces and reduced path visibility.',
    });
  }

  const effectiveColdC = elevationAdjustedTempC ?? current.temperatureC;
  if (effectiveColdC <= -5 || current.apparentTemperatureC <= -10) {
    alerts.push({
      id: 'extreme-cold-warning',
      title: 'Extreme Cold Warning',
      severity: 'warning',
      icon: 'severe_cold',
      detail: `Cold temperatures (feels like ${Math.round(current.apparentTemperatureC)}°C at grid elevation) increase hypothermia and frostbite risk. Use sub-zero layering and insulated hydration.`,
    });
  }

  const precautions: string[] = [];
  if (effectiveColdC <= 2 || (nighttimeTempRangeC && nighttimeTempRangeC.min <= 0)) {
    precautions.push(
      'Pack moisture-wicking base thermals, fleece mid-layer, windproof shell, warm gloves, and beanie for sub-zero windchill after dusk.',
    );
  }
  if ((next24hRainProbMaxPct ?? 0) >= 40 || next24hRainMm >= 3) {
    precautions.push(
      'Keep waterproof rain jacket, pack cover, and dry pouches accessible; wet steep descents require trekking poles and grippy footwear.',
    );
  }
  if (current.visibilityKm !== null && current.visibilityKm < 5) {
    precautions.push(
      'Reduced atmospheric visibility reported — stay with your guide on marked paths and keep offline GPX checkpoints ready.',
    );
  }
  if (current.uvIndex !== null && current.uvIndex >= 6) {
    precautions.push(
      'High UV radiation at mountain altitude: wear UV-400 sunglasses, sun hat, and broad-spectrum SPF 50+ sunscreen.',
    );
  }
  if (precautions.length === 0) {
    precautions.push(
      'Mountain weather shifts rapidly between valley bases and exposed ridges; carry a windproof layer, rain shell, headlamp, and verify conditions with local forest checkposts.',
    );
  }

  return {
    daytimeTempRangeC,
    nighttimeTempRangeC,
    next24hRainProbMaxPct,
    next24hSnowfallCm,
    next24hWindMaxKmh,
    next24hGustMaxKmh,
    hasThunderstormRisk24h,
    hasSnowfallRisk24h,
    modelElevationM,
    targetElevationM,
    elevationDiffM,
    elevationAdjustedTempC,
    precautions,
    alerts,
  };
}

export async function fetchDestinationWeather(params: {
  lat: number;
  lng: number;
  targetElevationM?: number | null;
  forceRefresh?: boolean;
}): Promise<DestinationWeatherBundle> {
  const { lat, lng, targetElevationM = null, forceRefresh = false } = params;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Location coordinates are unavailable for this trail point.');
  }

  // Never serve stale cached weather when offline
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    clearWeatherCache();
    throw new Error('You are currently offline. Live weather updates require an active internet connection.');
  }

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)},${targetElevationM ?? 'grid'}`;
  const now = Date.now();
  if (!forceRefresh) {
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat.toFixed(4));
  url.searchParams.set('longitude', lng.toFixed(4));
  url.searchParams.set(
    'current',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'rain',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'visibility',
      'uv_index',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(','),
  );
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'precipitation_probability',
      'precipitation',
      'rain',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'visibility',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'uv_index',
    ].join(','),
  );
  url.searchParams.set(
    'daily',
    [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'rain_sum',
      'snowfall_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
      'wind_direction_10m_dominant',
    ].join(','),
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);

  let payload: Record<string, any>;
  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Weather service returned HTTP ${res.status}.`);
    }
    payload = (await res.json()) as Record<string, any>;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Weather request timed out. Please try refreshing.');
    }
    throw err instanceof Error
      ? err
      : new Error('Unable to reach live weather service.');
  } finally {
    window.clearTimeout(timeout);
  }

  const cur = payload.current;
  const hourly = payload.hourly;
  const daily = payload.daily;
  if (!cur || !hourly || !daily || !Array.isArray(hourly.time) || !Array.isArray(daily.time)) {
    throw new Error('Weather provider returned an incomplete forecast payload.');
  }

  const utcOffsetSeconds = typeof payload.utc_offset_seconds === 'number' ? payload.utc_offset_seconds : 19800;
  const timezone = typeof payload.timezone === 'string' ? payload.timezone : 'Asia/Kolkata';
  const timezoneAbbreviation =
    typeof payload.timezone_abbreviation === 'string' ? payload.timezone_abbreviation : 'IST';
  const modelElevationM =
    typeof payload.elevation === 'number' && Number.isFinite(payload.elevation)
      ? Math.round(payload.elevation)
      : 0;

  const curWmo = decodeWmoWeatherCode(Number(cur.weather_code ?? 0));
  const current: CurrentWeatherData = {
    timeIso: String(cur.time ?? ''),
    temperatureC: Number(cur.temperature_2m ?? 0),
    apparentTemperatureC: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
    humidityPct: Math.round(Number(cur.relative_humidity_2m ?? 0)),
    windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
    windDirectionDeg: Math.round(Number(cur.wind_direction_10m ?? 0)),
    windDirectionCardinal: degToCardinal(Number(cur.wind_direction_10m)),
    windGustsKmh: typeof cur.wind_gusts_10m === 'number' ? Number(cur.wind_gusts_10m) : null,
    pressureHpa: Math.round(Number(cur.surface_pressure ?? 0)),
    visibilityKm:
      typeof cur.visibility === 'number' && Number.isFinite(cur.visibility)
        ? Number((cur.visibility / 1000).toFixed(1))
        : null,
    cloudCoverPct: Math.round(Number(cur.cloud_cover ?? 0)),
    precipitationMm: Number(cur.precipitation ?? 0),
    rainMm: Number(cur.rain ?? 0),
    snowfallCm: Number(cur.snowfall ?? 0),
    uvIndex: typeof cur.uv_index === 'number' && Number.isFinite(cur.uv_index) ? Number(cur.uv_index.toFixed(1)) : null,
    weatherCode: Number(cur.weather_code ?? 0),
    conditionLabel: curWmo.label,
    conditionKind: curWmo.kind,
    isDay: Number(cur.is_day ?? 1) === 1,
  };

  const hourlyAll: HourlyForecastPoint[] = hourly.time.map((t: string, idx: number) => {
    const code = Number(hourly.weather_code?.[idx] ?? 0);
    const decoded = decodeWmoWeatherCode(code);
    const datePart = t.split('T')[0] ?? '';
    const { shortDateLabel } = formatLocalDateParts(datePart);
    const visRaw = hourly.visibility?.[idx];
    return {
      timeIso: t,
      hourLabel: formatLocalTimePart(t),
      dayLabel: shortDateLabel,
      temperatureC: Number(hourly.temperature_2m?.[idx] ?? 0),
      apparentTemperatureC:
        typeof hourly.apparent_temperature?.[idx] === 'number'
          ? Number(hourly.apparent_temperature[idx])
          : null,
      humidityPct:
        typeof hourly.relative_humidity_2m?.[idx] === 'number'
          ? Math.round(hourly.relative_humidity_2m[idx])
          : null,
      precipitationProbPct:
        typeof hourly.precipitation_probability?.[idx] === 'number'
          ? Math.round(hourly.precipitation_probability[idx])
          : null,
      precipitationMm: Number(hourly.precipitation?.[idx] ?? 0),
      rainMm: Number(hourly.rain?.[idx] ?? 0),
      snowfallCm: Number(hourly.snowfall?.[idx] ?? 0),
      visibilityKm:
        typeof visRaw === 'number' && Number.isFinite(visRaw)
          ? Number((visRaw / 1000).toFixed(1))
          : null,
      windSpeedKmh: Number(hourly.wind_speed_10m?.[idx] ?? 0),
      windDirectionDeg:
        typeof hourly.wind_direction_10m?.[idx] === 'number'
          ? Math.round(hourly.wind_direction_10m[idx])
          : null,
      windGustsKmh:
        typeof hourly.wind_gusts_10m?.[idx] === 'number'
          ? Number(hourly.wind_gusts_10m[idx])
          : null,
      uvIndex:
        typeof hourly.uv_index?.[idx] === 'number'
          ? Number(Number(hourly.uv_index[idx]).toFixed(1))
          : null,
      weatherCode: code,
      conditionLabel: decoded.label,
      conditionKind: decoded.kind,
    };
  });

  // Slice 24 hours starting from current local hour
  const curHourPrefix = current.timeIso.slice(0, 13);
  let startHourIdx = hourlyAll.findIndex((h) => h.timeIso.slice(0, 13) >= curHourPrefix);
  if (startHourIdx < 0) startHourIdx = 0;
  const hourlyNext24h = hourlyAll.slice(startHourIdx, startHourIdx + 24);

  const dailyList: DailyForecastPoint[] = daily.time.map((dateStr: string, idx: number) => {
    const code = Number(daily.weather_code?.[idx] ?? 0);
    const decoded = decodeWmoWeatherCode(code);
    const { dayLabel, shortDateLabel } = formatLocalDateParts(dateStr);
    const sunriseIso = String(daily.sunrise?.[idx] ?? '');
    const sunsetIso = String(daily.sunset?.[idx] ?? '');
    const dirDeg =
      typeof daily.wind_direction_10m_dominant?.[idx] === 'number'
        ? Math.round(daily.wind_direction_10m_dominant[idx])
        : null;
    return {
      dateIso: dateStr,
      dayLabel: idx === 0 ? 'Today' : dayLabel,
      shortDateLabel,
      weatherCode: code,
      conditionLabel: decoded.label,
      conditionKind: decoded.kind,
      tempMinC: Number(daily.temperature_2m_min?.[idx] ?? 0),
      tempMaxC: Number(daily.temperature_2m_max?.[idx] ?? 0),
      sunriseIso,
      sunsetIso,
      sunriseLabel: formatLocalTimePart(sunriseIso),
      sunsetLabel: formatLocalTimePart(sunsetIso),
      uvIndexMax:
        typeof daily.uv_index_max?.[idx] === 'number'
          ? Number(Number(daily.uv_index_max[idx]).toFixed(1))
          : null,
      precipitationSumMm: Number(daily.precipitation_sum?.[idx] ?? 0),
      rainSumMm: Number(daily.rain_sum?.[idx] ?? 0),
      snowfallSumCm: Number(daily.snowfall_sum?.[idx] ?? 0),
      precipProbMaxPct:
        typeof daily.precipitation_probability_max?.[idx] === 'number'
          ? Math.round(daily.precipitation_probability_max[idx])
          : null,
      windSpeedMaxKmh: Number(daily.wind_speed_10m_max?.[idx] ?? 0),
      windGustsMaxKmh:
        typeof daily.wind_gusts_10m_max?.[idx] === 'number'
          ? Number(daily.wind_gusts_10m_max[idx])
          : null,
      windDirectionDeg: dirDeg,
      windDirectionCardinal: degToCardinal(dirDeg),
    };
  });

  const insights = buildInsightsAndAlerts({
    current,
    hourlyNext24h,
    daily0: dailyList[0],
    modelElevationM,
    targetElevationM,
  });

  const fetchedDate = new Date();
  const bundle: DestinationWeatherBundle = {
    provider: 'Open-Meteo',
    fetchedAtIso: fetchedDate.toISOString(),
    fetchedAtLocalLabel: `${formatDestinationClockFromOffset(fetchedDate, utcOffsetSeconds)} (${timezoneAbbreviation})`,
    requestedLat: lat,
    requestedLng: lng,
    gridLat: Number(payload.latitude ?? lat),
    gridLng: Number(payload.longitude ?? lng),
    modelElevationM,
    targetElevationM,
    timezone,
    timezoneAbbreviation,
    utcOffsetSeconds,
    current,
    todaySunriseLabel: dailyList[0]?.sunriseLabel ?? '—',
    todaySunsetLabel: dailyList[0]?.sunsetLabel ?? '—',
    hourlyNext24h,
    hourlyAll,
    daily: dailyList,
    insights,
  };

  weatherCache.set(cacheKey, {
    expiresAt: now + LIVE_CACHE_TTL_MS,
    data: bundle,
  });

  return bundle;
}
