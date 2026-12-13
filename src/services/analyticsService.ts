import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db } from '../firebase';

export type TrailAnalyticsEventName =
  | 'destination_search'
  | 'destination_view'
  | 'trail_map_view'
  | 'trail_map_download'
  | 'checklist_interaction'
  | 'budget_calculator_use'
  | 'maku_interaction'
  | 'trip_planner_use'
  | 'weather_section_view';

export type AuthAnalyticsEventName = 'sign_up' | 'login';
export type AuthMethod = 'email' | 'google';

type GtagFn = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagFn;
    __GA4_MEASUREMENT_ID__?: string;
    __GA4_DEBUG__?: boolean;
  }
}

let initializedMeasurementId = '';
let initPromise: Promise<string> | null = null;
let lastTrackedPath = '';
const recentEventThrottle = new Map<string, number>();
const recordedSignUpKeys = new Set<string>();
const recentLoginThrottle = new Map<string, number>();

const SIGNUP_STORAGE_PREFIX = 'trailrail_ga_signup_';

function isValidMeasurementId(val: string): boolean {
  return /^(G|GT|AW|DC)-[A-Z0-9]+$/i.test(val.trim());
}

function isDebugModeActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__GA4_DEBUG__) return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('ga_debug') === '1' || params.get('debug_mode') === 'true') {
      window.__GA4_DEBUG__ = true;
      return true;
    }
    if (window.localStorage?.getItem('trailrail_ga_debug') === '1') {
      window.__GA4_DEBUG__ = true;
      return true;
    }
  } catch {
    // Ignore storage/URL access errors
  }
  return false;
}

function isCrossOriginIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function ensureGtagFunction(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    // Official Google tag snippet MUST push `arguments` (not a rest Array) to dataLayer
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    } as unknown as GtagFn;
  }
}

function detectPreinstalledMeasurementId(): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return '';
  const windowId = (window.__GA4_MEASUREMENT_ID__ ?? '').trim();
  const existingScript = document.querySelector<HTMLScriptElement>(
    'script[src*="googletagmanager.com/gtag/js"]',
  );
  if (isValidMeasurementId(windowId) && existingScript) {
    return windowId;
  }
  if (existingScript?.src) {
    try {
      const parsed = new URL(existingScript.src, window.location.origin);
      const queryId = (parsed.searchParams.get('id') ?? '').trim();
      if (isValidMeasurementId(queryId)) {
        return queryId;
      }
    } catch {
      // Ignore malformed script src
    }
  }
  return '';
}

function injectGtagScript(measurementId: string): void {
  if (typeof document === 'undefined' || !isValidMeasurementId(measurementId)) return;
  if (initializedMeasurementId === measurementId) return;

  // Respect server-injected <head> Google tag without duplicating script or config calls
  const preinstalledId = detectPreinstalledMeasurementId();
  if (preinstalledId) {
    initializedMeasurementId = preinstalledId;
    ensureGtagFunction();
    return;
  }

  initializedMeasurementId = measurementId;
  window.__GA4_MEASUREMENT_ID__ = measurementId;
  ensureGtagFunction();

  window.gtag?.('js', new Date());

  const configParams: Record<string, unknown> = {
    send_page_view: false,
  };
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && isCrossOriginIframe()) {
    configParams.cookie_flags = 'SameSite=None;Secure';
  }
  if (isDebugModeActive()) {
    configParams.debug_mode = true;
  }
  window.gtag?.('config', measurementId, configParams);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  script.setAttribute('data-ga4-id', measurementId);
  document.head.appendChild(script);
}

export async function initAnalytics(): Promise<string> {
  if (initializedMeasurementId) return initializedMeasurementId;

  const preinstalledId = detectPreinstalledMeasurementId();
  if (preinstalledId) {
    initializedMeasurementId = preinstalledId;
    ensureGtagFunction();
    return preinstalledId;
  }

  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const resp = await fetch('/api/analytics/config', { cache: 'no-store' });
      if (resp.ok) {
        const data = (await resp.json()) as { measurementId?: string };
        const serverId = (data.measurementId ?? '').trim();
        if (isValidMeasurementId(serverId)) {
          injectGtagScript(serverId);
          return serverId;
        }
      }
    } catch {
      // Offline or API unavailable: try build-time fallback
    }

    const envId = (import.meta.env?.VITE_GA4_MEASUREMENT_ID ?? '').trim();
    const cfgId = (firebaseConfig.measurementId ?? '').trim();
    const fallbackId = isValidMeasurementId(envId)
      ? envId
      : isValidMeasurementId(cfgId)
        ? cfgId
        : '';

    if (fallbackId) {
      injectGtagScript(fallbackId);
      return fallbackId;
    }

    initPromise = null;
    return '';
  })();

  return initPromise;
}

export function getActiveMeasurementId(): string {
  return initializedMeasurementId;
}

export function trackPageView(pagePath: string, pageTitle: string): void {
  if (typeof window === 'undefined') return;
  const normalizedPath = pagePath.trim() || '/';
  if (lastTrackedPath === normalizedPath) {
    return;
  }
  lastTrackedPath = normalizedPath;

  const dispatch = () => {
    if (typeof window.gtag !== 'function' || !initializedMeasurementId) return;
    const params: Record<string, unknown> = {
      page_path: normalizedPath,
      page_title: pageTitle,
      page_location: `${window.location.origin}${normalizedPath}`,
    };
    if (isDebugModeActive()) {
      params.debug_mode = true;
    }
    window.gtag('event', 'page_view', params);
  };

  if (initializedMeasurementId) {
    dispatch();
  } else {
    void initAnalytics().then((id) => {
      if (id) dispatch();
    });
  }
}

function hashDedupeKey(raw: string): string {
  // Simple non-reversible client-only FNV-1a hash so raw UID is not kept in sessionStorage keys
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Sends GA4 recommended `sign_up` or `login` event after confirmed authentication.
 * Strictly excludes PII (never sends email, name, uid, or password).
 */
export function trackAuthEvent(
  eventName: AuthAnalyticsEventName,
  method: AuthMethod,
  dedupeSubjectId?: string,
): void {
  if (typeof window === 'undefined') return;
  const subjectHash = dedupeSubjectId ? hashDedupeKey(dedupeSubjectId) : 'anon';

  if (eventName === 'sign_up') {
    const key = `${method}:${subjectHash}`;
    if (recordedSignUpKeys.has(key)) return;
    try {
      if (window.sessionStorage?.getItem(`${SIGNUP_STORAGE_PREFIX}${key}`) === '1') {
        recordedSignUpKeys.add(key);
        return;
      }
      window.sessionStorage?.setItem(`${SIGNUP_STORAGE_PREFIX}${key}`, '1');
    } catch {
      // Ignore storage errors
    }
    recordedSignUpKeys.add(key);
  } else {
    const key = `login:${method}:${subjectHash}`;
    const now = Date.now();
    const lastFired = recentLoginThrottle.get(key) ?? 0;
    if (now - lastFired < 5_000) return;
    recentLoginThrottle.set(key, now);
  }

  const dispatch = () => {
    if (typeof window.gtag !== 'function' || !initializedMeasurementId) return;
    const params: Record<string, unknown> = {
      method,
    };
    if (isDebugModeActive()) {
      params.debug_mode = true;
    }
    window.gtag('event', eventName, params);
  };

  if (initializedMeasurementId) {
    dispatch();
  } else {
    void initAnalytics().then((id) => {
      if (id) dispatch();
    });
  }
}

function getLocalDayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function trackFeatureEvent(
  eventName: TrailAnalyticsEventName,
  options?: {
    destId?: string;
    route?: string;
    detail?: string;
    cooldownMs?: number;
  },
): void {
  if (typeof window === 'undefined') return;
  const destId = (options?.destId ?? '').trim().slice(0, 60);
  const route = (options?.route ?? 'home').trim().slice(0, 40) || 'home';
  const cooldownMs = options?.cooldownMs ?? 12_000;
  const dedupeKey = `${eventName}:${route}:${destId}`;
  const now = Date.now();
  const lastFired = recentEventThrottle.get(dedupeKey) ?? 0;

  if (now - lastFired < cooldownMs) {
    return;
  }
  recentEventThrottle.set(dedupeKey, now);

  const sendGaEvent = () => {
    if (typeof window.gtag === 'function' && initializedMeasurementId) {
      const params: Record<string, unknown> = {
        destination_id: destId || undefined,
        app_route: route,
        feature_detail: options?.detail?.slice(0, 60) || undefined,
      };
      if (isDebugModeActive()) {
        params.debug_mode = true;
      }
      window.gtag('event', eventName, params);
    }
  };

  if (initializedMeasurementId) {
    sendGaEvent();
  } else {
    void initAnalytics().then((id) => {
      if (id) sendGaEvent();
    });
  }

  // Record verified member interaction in Firestore for Admin Feature & Activity Console
  const currentUser = auth.currentUser;
  if (
    currentUser &&
    currentUser.emailVerified &&
    (typeof navigator === 'undefined' || navigator.onLine !== false)
  ) {
    const eventId = `evt-${now}-${Math.random().toString(36).slice(2, 8)}`;
    void setDoc(doc(db, 'analyticsEvents', eventId), {
      actorUid: currentUser.uid,
      eventName,
      destId,
      route,
      dayKey: getLocalDayKey(),
      createdAt: serverTimestamp(),
    }).catch(() => {
      // Telemetry write failures must never interrupt normal user journeys
    });
  }
}
