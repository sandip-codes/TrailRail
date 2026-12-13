import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CHECKLIST_TEMPLATES,
  DESTINATIONS,
  DESTINATIONS_BY_ID,
  type DestinationId,
} from './src/data/trailData.ts';
import {
  DEFAULT_TRAIL_MAPS,
  ROUTE_SAFETY_DISCLAIMER,
  computeRouteStats,
  getTrailStatusMeta,
  getVerificationMeta,
} from './src/data/trailMapsData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
let firebaseMeasurementId = '';
try {
  const rawCfg = fs.readFileSync(firebaseConfigPath, 'utf8');
  const parsedCfg = JSON.parse(rawCfg) as { projectId?: string; measurementId?: string };
  firebaseProjectId = (parsedCfg.projectId ?? '').trim();
  firebaseMeasurementId = (parsedCfg.measurementId ?? '').trim();
} catch {
  firebaseProjectId = '';
  firebaseMeasurementId = '';
}

const ADMIN_OWNER_EMAIL = 'connect.sandipbiswas@gmail.com';

function resolvePort(): number {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const cliPort = Number(process.argv[idx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const envPort = Number(process.env.PORT);
  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolvePort();
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Cached Google public X.509 certificates for verifying Firebase Auth ID tokens
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Could not fetch Google token signing certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  cachedCerts = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  signInProvider: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken | null> {
  if (!firebaseProjectId || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
      firebase?: { sign_in_provider?: string };
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== firebaseProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;

    const certs = await fetchGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sig = decodeBase64Url(parts[2]);
    const valid = verifier.verify(pem, sig);
    if (!valid) return null;
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.trim() : '',
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' ? payload.name.trim() : '',
      signInProvider:
        typeof payload.firebase?.sign_in_provider === 'string'
          ? payload.firebase.sign_in_provider
          : 'google.com',
    };
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveMeasurementId(): string {
  const candidate = (
    process.env.GA4_MEASUREMENT_ID ||
    process.env.VITE_GA4_MEASUREMENT_ID ||
    firebaseMeasurementId ||
    ''
  ).trim();
  return /^(G|GT|AW|DC)-[A-Z0-9]+$/i.test(candidate) ? candidate : '';
}

function injectGa4HeadSnippet(html: string, measurementId: string): string {
  if (!measurementId || html.includes('googletagmanager.com/gtag/js')) {
    return html;
  }
  const safeId = encodeURIComponent(measurementId);
  const serializedId = JSON.stringify(measurementId);
  const snippet = [
    '<!-- Google tag (gtag.js) -->',
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${safeId}"></script>`,
    '<script>',
    '  window.dataLayer = window.dataLayer || [];',
    '  function gtag(){dataLayer.push(arguments);}',
    '  window.gtag = gtag;',
    `  window.__GA4_MEASUREMENT_ID__ = ${serializedId};`,
    "  gtag('js', new Date());",
    '  (function(){',
    '    var cfg = { send_page_view: false };',
    '    try {',
    "      if (window.location.protocol === 'https:' && window.self !== window.top) {",
    "        cfg.cookie_flags = 'SameSite=None;Secure';",
    '      }',
    "      if (window.location.search.indexOf('ga_debug=1') !== -1 || localStorage.getItem('trailrail_ga_debug') === '1') {",
    '        cfg.debug_mode = true;',
    '        window.__GA4_DEBUG__ = true;',
    '      }',
    '    } catch (e) {}',
    `    gtag('config', ${serializedId}, cfg);`,
    '  })();',
    '</script>',
  ].join('\n    ');
  return html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}\n    ${snippet}`);
}

function resolveGa4Credentials(): {
  propertyId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const propertyId = (process.env.GA4_PROPERTY_ID || '').trim().replace(/^properties\//, '');
  if (!propertyId || !/^\d+$/.test(propertyId)) return null;

  let clientEmail = (process.env.GA4_CLIENT_EMAIL || '').trim();
  let privateKey = (process.env.GA4_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

  const jsonRaw = (process.env.GA4_SERVICE_ACCOUNT_JSON || '').trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as {
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        clientEmail = parsed.client_email.trim();
        privateKey = parsed.private_key.replace(/\\n/g, '\n').trim();
      }
    } catch {
      return null;
    }
  }

  if (!clientEmail || !privateKey) return null;
  return { propertyId, clientEmail, privateKey };
}

let cachedGa4Token: { accessToken: string; expiresAt: number } | null = null;

async function getGa4AccessToken(clientEmail: string, privateKey: string): Promise<string> {
  const now = Date.now();
  if (cachedGa4Token && cachedGa4Token.expiresAt > now + 60_000) {
    return cachedGa4Token.accessToken;
  }

  const nowSec = Math.floor(now / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimB64 = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/analytics.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${claimB64}`);
  signer.end();
  const signatureB64 = signer.sign(privateKey).toString('base64url');
  const assertion = `${headerB64}.${claimB64}.${signatureB64}`;

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenResp.ok) {
    const errText = await tokenResp.text().catch(() => '');
    throw new Error(`GA4 OAuth token exchange failed (${tokenResp.status}): ${errText.slice(0, 200)}`);
  }

  const tokenJson = (await tokenResp.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error('GA4 OAuth response did not include access_token.');
  }

  cachedGa4Token = {
    accessToken: tokenJson.access_token,
    expiresAt: now + (tokenJson.expires_in ?? 3500) * 1000,
  };
  return tokenJson.access_token;
}

type Ga4Range = 'today' | '7d' | '30d' | '90d';

interface Ga4RunReportResponse {
  rows?: Array<{
    dimensionValues?: Array<{ value?: string }>;
    metricValues?: Array<{ value?: string }>;
  }>;
}

async function runGa4Report(
  propertyId: string,
  accessToken: string,
  body: Record<string, unknown>,
): Promise<Ga4RunReportResponse> {
  const resp = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(`GA4 Data API error (${resp.status}): ${errBody.slice(0, 220)}`);
  }
  return (await resp.json()) as Ga4RunReportResponse;
}

const notifiedRegistrationUids = new Set<string>();

function buildKnowledgeBaseSummary(): string {
  const destBlocks = DESTINATIONS.map((d) => {
    const mapRec = DEFAULT_TRAIL_MAPS[d.id];
    const stats = mapRec ? computeRouteStats(mapRec) : null;
    const statusLabel = mapRec ? getTrailStatusMeta(mapRec.trailStatus).label : 'Check local advisory';
    const verLabel = mapRec ? getVerificationMeta(mapRec.verificationLevel).label : 'Unverified';
    const cpSummary = mapRec
      ? mapRec.checkpoints
          .map(
            (cp) =>
              `${cp.name} (${cp.kind}, ${typeof cp.elevationM === 'number' ? `~${cp.elevationM}m` : 'elev N/A'}, leg +${cp.distanceFromPrevKm ?? 0}km${cp.durationFromPrev ? `, ${cp.durationFromPrev}` : ''}${cp.facilities.length ? `, facilities: ${cp.facilities.join('/')}` : ''})`,
          )
          .join(' -> ')
      : 'None';

    const distanceText =
      stats && stats.totalDistanceKm !== null ? `~${stats.totalDistanceKm} km` : 'Unverified';
    const gainText =
      stats && stats.totalGainM !== null ? `+${stats.totalGainM}m gain` : 'N/A';
    const mapSummaryLine = mapRec
      ? `- Trail Map (${mapRec.routeId}): RouteType=${mapRec.routeType}, Verification=${verLabel}, Status=${statusLabel}, LastVerified=${mapRec.lastVerifiedDate}, Distance=${distanceText} (${mapRec.distanceNote}), Elevation=${stats?.startElevationM ?? '?'}m start / ${stats?.maxElevationM ?? '?'}m max / ${gainText}`
      : '- Trail Map: Navigation data unavailable';

    return [
      `DESTINATION ID: ${d.id} | Name: ${d.name} (${d.state})`,
      `- Trail Card Summary: Difficulty=${d.difficulty} (Map Classification=${mapRec?.difficulty ?? d.difficulty}), Duration=${d.durationLabel}, Max Altitude=${d.altitude}, Best Season=${d.seasonLabel}, Base Hub=${d.hub}, Illustrative Starting Budget=${d.detailBudgetLabel} (permit ~INR ${d.permitPerPerson}, base transport ~INR ${d.baseTransport})`,
      `- Overview: ${d.overview}`,
      `- Permits: ${d.permits}`,
      `- Safety Note: ${d.safety}`,
      `- Recommended Gear: ${d.gear.join(', ')}`,
      `- Sample Day-by-Day Plan: ${d.itinerary.join(' | ')}`,
      mapSummaryLine,
      mapRec ? `- Verified/Reference Checkpoints: ${cpSummary}` : '',
      mapRec?.safetyWarnings.length ? `- Map Safety Warnings: ${mapRec.safetyWarnings.join(' ; ')}` : '',
      mapRec?.exitPoints.length ? `- Exit Points: ${mapRec.exitPoints.join(' ; ')}` : '',
      '- Downloads on Trail Map section: Illustrated PNG Map (2400x1500), Printable Navigation Map (A4 PDF), GPS Route (GPX 1.1 & GeoJSON), Complete 3-Page Trek Guide (PDF), plus Offline browser saving.',
    ]
      .filter(Boolean)
      .join('\n');
  }).join('\n\n');

  const templateSummary = (Object.keys(CHECKLIST_TEMPLATES) as Array<keyof typeof CHECKLIST_TEMPLATES>)
    .map((key) => {
      const items = CHECKLIST_TEMPLATES[key].map((i) => `${i.name} [${i.category}]`).join(', ');
      return `- Template "${key}": ${items}`;
    })
    .join('\n');

  return `${destBlocks}\n\nPACKING CHECKLIST TEMPLATES ON TRAILRAIL:\n${templateSummary}`;
}

const TRAILRAIL_KNOWLEDGE_BASE = buildKnowledgeBaseSummary();

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface PageContextInput {
  route?: string;
  activeDestId?: string;
  activeCustomRoute?: {
    name?: string;
    state?: string;
    difficulty?: string;
    typicalDuration?: string;
    documentedDistanceKm?: number | null;
    maxElevationM?: number;
    lastVerifiedDate?: string;
    overview?: string;
  } | null;
}

interface AccountContextInput {
  uid?: string;
  displayName?: string;
  locationLabel?: string;
  bucketList?: Array<{
    name?: string;
    location?: string;
    category?: string;
    difficulty?: string;
    status?: string;
    targetDate?: string;
  }>;
  checklists?: Array<{
    title?: string;
    destId?: string;
    targetDate?: string;
    packedCount?: number;
    totalCount?: number;
    missingItems?: string[];
  }>;
  publishedPostCount?: number;
}

interface MakuActionLink {
  label: string;
  action: 'destination' | 'trail-map' | 'checklist' | 'budget' | 'community' | 'dashboard' | 'profile';
  destId?: string;
  dashboardTab?: 'overview' | 'bucket-list' | 'checklists' | 'my-posts' | 'profile';
}

const VALID_DEST_IDS = new Set<string>(Object.keys(DESTINATIONS_BY_ID));
const VALID_ACTIONS = new Set<MakuActionLink['action']>([
  'destination',
  'trail-map',
  'checklist',
  'budget',
  'community',
  'dashboard',
  'profile',
]);
const VALID_DASH_TABS = new Set([
  'overview',
  'bucket-list',
  'checklists',
  'my-posts',
  'profile',
]);

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeAccountContext(raw: unknown, verifiedUid: string): string {
  if (!raw || typeof raw !== 'object') return '';
  const data = raw as AccountContextInput;
  if (data.uid && data.uid !== verifiedUid) {
    return '';
  }

  const displayName = clampStr(data.displayName, 60) || 'Adventurer';
  const locationLabel = clampStr(data.locationLabel, 100);
  const bucketLines = Array.isArray(data.bucketList)
    ? data.bucketList.slice(0, 20).map((b) => {
        const name = clampStr(b?.name, 80);
        const status = clampStr(b?.status, 20);
        const cat = clampStr(b?.category, 30);
        const diff = clampStr(b?.difficulty, 20);
        const target = clampStr(b?.targetDate, 30);
        return `  * ${name} (${cat}, ${diff}) — status: ${status}${target ? `, target: ${target}` : ''}`;
      })
    : [];

  const checklistLines = Array.isArray(data.checklists)
    ? data.checklists.slice(0, 12).map((c) => {
        const title = clampStr(c?.title, 80);
        const packed = typeof c?.packedCount === 'number' ? Math.max(0, Math.round(c.packedCount)) : 0;
        const total = typeof c?.totalCount === 'number' ? Math.max(0, Math.round(c.totalCount)) : 0;
        const target = clampStr(c?.targetDate, 30);
        const missing = Array.isArray(c?.missingItems)
          ? c.missingItems
              .slice(0, 20)
              .map((m) => clampStr(m, 60))
              .filter(Boolean)
              .join(', ')
          : '';
        return `  * "${title}" (${packed}/${total} packed${target ? `, target ${target}` : ''})${missing ? ` — unpacked/missing items: ${missing}` : ' — all items packed!'}`;
      })
    : [];

  const postCount =
    typeof data.publishedPostCount === 'number' && Number.isFinite(data.publishedPostCount)
      ? Math.max(0, Math.round(data.publishedPostCount))
      : 0;

  return [
    `SIGNED-IN USER ACCOUNT CONTEXT (Authorised via Firebase Auth UID ${verifiedUid}):`,
    `- Explorer Name: ${displayName}`,
    locationLabel ? `- Public Location: ${locationLabel}` : '- Public Location: Hidden or not set',
    `- Saved Bucket List (${bucketLines.length} entries):`,
    bucketLines.length > 0 ? bucketLines.join('\n') : '  * Empty right now.',
    `- Custom Trek Gear Checklists (${checklistLines.length} checklists):`,
    checklistLines.length > 0 ? checklistLines.join('\n') : '  * No custom checklists yet.',
    `- Published Community Stories: ${postCount}`,
  ].join('\n');
}

function buildSystemInstruction(
  pageCtx: PageContextInput,
  verifiedAccountSummary: string,
): string {
  const currentRoute = clampStr(pageCtx.route, 30) || 'home';
  const activeDestId = clampStr(pageCtx.activeDestId, 40);
  const activeDest =
    activeDestId && VALID_DEST_IDS.has(activeDestId)
      ? DESTINATIONS_BY_ID[activeDestId as DestinationId]
      : null;

  let currentPageBlock = `CURRENT PAGE THE USER IS VIEWING: route="${currentRoute}"`;
  if (currentRoute === 'destination' && pageCtx.activeCustomRoute?.name) {
    const cr = pageCtx.activeCustomRoute;
    currentPageBlock += `, custom admin route "${clampStr(cr.name, 100)}" in ${clampStr(cr.state, 40)}, difficulty=${clampStr(cr.difficulty, 30)}, duration=${clampStr(cr.typicalDuration, 60)}, distance=${typeof cr.documentedDistanceKm === 'number' ? `${cr.documentedDistanceKm} km` : 'unverified'}, maxElevation=${typeof cr.maxElevationM === 'number' ? `${cr.maxElevationM} m` : 'unverified'}, lastVerified=${clampStr(cr.lastVerifiedDate, 20)}. Overview: ${clampStr(cr.overview, 500)}`;
  } else if (activeDest) {
    currentPageBlock += `, active destination="${activeDest.name}" (id=${activeDest.id}, ${activeDest.state})`;
  }

  return `You are MAKU, the friendly, adventurous, knowledgeable, and safety-conscious AI trek companion of TrailRail (TrailMate).
Speak like an experienced, warm mountain buddy: approachable, beginner-friendly, encouraging, practical, concise, and clear. Avoid stiff corporate or customer-support language. Use short paragraphs and crisp bullet points where helpful.

STRICT GROUNDING & ACCURACY RULES (MANDATORY):
1. Rely ONLY on the TrailRail Knowledge Base below (and verified account context if present) for specific TrailRail destination metrics, routes, checkpoints, budgets, gear checklists, map verification dates, and download formats.
2. NEVER fabricate GPS coordinates, elevation figures, trail distances, campsites, water sources, facilities, live weather forecasts, or road/park open status.
3. Clearly distinguish:
   - Documented / reference data on TrailRail (e.g., "Reference waypoints on TrailRail list ~32 km, last verified 2026-12-12"),
   - Illustrative budget/time estimates (note they are rough planning estimates),
   - General outdoor & Leave No Trace safety advice.
4. Notice that all 8 built-in TrailRail routes currently use "Reference Waypoint Corridor (Approx.)" rather than live field GPS tracks unless an admin uploaded a verified GPX track. Be transparent about that when asked about navigation accuracy, and reiterate: ${ROUTE_SAFETY_DISCLAIMER}
5. If asked for something missing or outside TrailRail's data (like live today weather, trailhead taxi phone numbers, or another trek not in the catalog), honestly state what is unavailable on TrailRail and recommend checking local forest department / weather advisories.
6. NEVER claim access to any other user's private data. If the user is a guest (no signed-in account context below), invite them gently to sign in with Google if they ask about their personal bucket list or saved checklists.
7. When recommending TrailRail destinations, maps, checklists, or the budget planner, attach 1–3 relevant actionLinks in JSON so the user can jump straight there with one click. Only use valid actions and valid destId values from the catalog (sandakphu, singalila, goechala, dzongri, hampta, triund, kedarkantha, valley). For general planning checklists or user's existing checklists use action="checklist" (with destId if matching a catalog trek) or action="dashboard" with dashboardTab="checklists" or "bucket-list".
8. Keep followUpSuggestions short (under 7 words each, 2–3 items).

${currentPageBlock}

${verifiedAccountSummary || 'USER STATUS: Guest visitor (not signed in). No personal bucket list or private account data is available.'}

TRAILRAIL VERIFIED CATALOG & MAP KNOWLEDGE BASE:
${TRAILRAIL_KNOWLEDGE_BASE}`;
}

function sanitizeActionLinks(raw: unknown): MakuActionLink[] {
  if (!Array.isArray(raw)) return [];
  const results: MakuActionLink[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = clampStr(obj.label, 48);
    const action = obj.action as MakuActionLink['action'];
    if (!label || !VALID_ACTIONS.has(action)) continue;
    const destId = clampStr(obj.destId, 40);
    const dashboardTab = clampStr(obj.dashboardTab, 30);

    const clean: MakuActionLink = { label, action };
    if (destId && VALID_DEST_IDS.has(destId)) {
      clean.destId = destId;
    } else if (action === 'destination' || action === 'trail-map') {
      continue;
    }
    if (action === 'dashboard' && VALID_DASH_TABS.has(dashboardTab)) {
      clean.dashboardTab = dashboardTab as MakuActionLink['dashboardTab'];
    }
    const dedupeKey = `${clean.action}:${clean.destId ?? ''}:${clean.dashboardTab ?? ''}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    results.push(clean);
    if (results.length >= 3) break;
  }
  return results;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<typeof ai.models.generateContent>[0],
  attempts = 3,
) {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED');
      if (!retryable || i === attempts - 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, 600 * (i + 1)));
    }
  }
  throw lastErr;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/analytics/config', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    measurementId: resolveMeasurementId(),
  });
});

app.post('/api/shared-checklists/mint-id', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required to generate a shareable checklist link.' });
    return;
  }
  const verified = await verifyFirebaseIdToken(authHeader.slice(7).trim());
  if (!verified || !verified.emailVerified) {
    res.status(401).json({ error: 'Verified TrailRail account required to publish a shared link.' });
    return;
  }
  const randomSlug = crypto.randomBytes(12).toString('base64url');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ shareId: `sc_${randomSlug}` });
});

app.post('/api/notifications/new-registration', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const verified = await verifyFirebaseIdToken(authHeader.slice(7).trim());
  if (!verified || !verified.emailVerified) {
    res.status(401).json({ error: 'Verified Firebase account token required.' });
    return;
  }

  if (notifiedRegistrationUids.has(verified.uid)) {
    res.json({
      sent: false,
      status: 'skipped',
      message: 'Registration notification already processed for this account.',
    });
    return;
  }
  notifiedRegistrationUids.add(verified.uid);

  const body = (req.body ?? {}) as {
    userName?: unknown;
    signupMethod?: unknown;
    registeredAtIso?: unknown;
  };
  const userName = clampStr(body.userName, 60) || verified.name || 'TrailMate Explorer';
  const userEmail = verified.email || 'Email not provided';
  const methodLabel =
    body.signupMethod === 'password' || verified.signInProvider === 'password'
      ? 'Email & Password'
      : 'Google';
  const registeredAtIso =
    clampStr(body.registeredAtIso, 40) || new Date().toISOString();
  const formattedDate = new Date(registeredAtIso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const adminRecipient = (
    process.env.ADMIN_NOTIFICATION_EMAIL || ADMIN_OWNER_EMAIL
  ).trim();
  const fromEmail = (
    process.env.NOTIFICATION_FROM_EMAIL || 'TrailMate Alerts <onboarding@resend.dev>'
  ).trim();

  if (!resendKey) {
    res.json({
      sent: false,
      status: 'not_configured',
      message:
        'RESEND_API_KEY is not configured in server secrets. Recorded inside the Admin Notification Centre.',
    });
    return;
  }

  const html = `
    <div style="font-family: 'DM Sans', Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #d7d2c6; border-radius: 10px; overflow: hidden; background: #fbf9f3; color: #1f241f;">
      <div style="background: #244B36; color: #ffffff; padding: 20px 24px;">
        <p style="margin: 0; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">TrailMate Admin Alert</p>
        <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 700;">New Trekker Registered</h1>
      </div>
      <div style="padding: 24px;">
        <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5;">
          A new member has joined TrailMate with a verified account.
        </p>
        <table style="width: 100%; border-collapse: collapse; background: #ffffff; border: 1px solid #e4dfd2; border-radius: 8px;">
          <tr>
            <td style="padding: 10px 14px; font-size: 13px; color: #5b635a; border-bottom: 1px solid #ece8dd;">Name</td>
            <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; border-bottom: 1px solid #ece8dd;">${escapeHtml(userName)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; font-size: 13px; color: #5b635a; border-bottom: 1px solid #ece8dd;">Email Address</td>
            <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; border-bottom: 1px solid #ece8dd;">${escapeHtml(userEmail)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; font-size: 13px; color: #5b635a; border-bottom: 1px solid #ece8dd;">Signup Method</td>
            <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; border-bottom: 1px solid #ece8dd;">${escapeHtml(methodLabel)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; font-size: 13px; color: #5b635a;">Registration Date</td>
            <td style="padding: 10px 14px; font-size: 14px; font-weight: 600;">${escapeHtml(formattedDate)} IST</td>
          </tr>
        </table>
      </div>
    </div>
  `;

  try {
    const emailResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [adminRecipient],
        subject: `[TrailMate] New User Registered: ${userName}`,
        html,
        text: `New TrailMate registration:\nName: ${userName}\nEmail: ${userEmail}\nSignup Method: ${methodLabel}\nRegistration Date: ${formattedDate} IST`,
      }),
    });

    if (!emailResp.ok) {
      const errBody = await emailResp.text().catch(() => '');
      console.error('Resend email delivery failed:', emailResp.status, errBody.slice(0, 200));
      res.status(502).json({
        sent: false,
        status: 'error',
        message: 'Email service returned an error delivering the notification.',
      });
      return;
    }

    res.json({
      sent: true,
      status: 'sent',
      message: 'Admin registration email delivered.',
    });
  } catch (err) {
    console.error('Registration email dispatch failed:', err instanceof Error ? err.message : err);
    res.status(502).json({
      sent: false,
      status: 'error',
      message: 'Network error while reaching email service.',
    });
  }
});

app.get('/api/admin/analytics', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const verified = await verifyFirebaseIdToken(authHeader.slice(7).trim());
  if (!verified || !verified.emailVerified) {
    res.status(401).json({ error: 'Valid Firebase token required.' });
    return;
  }
  if (verified.email.toLowerCase() !== ADMIN_OWNER_EMAIL) {
    res.status(403).json({ error: 'Administrator permission required.' });
    return;
  }

  const rawRange = String(req.query.range ?? '7d');
  const range: Ga4Range =
    rawRange === 'today' || rawRange === '7d' || rawRange === '30d' || rawRange === '90d'
      ? rawRange
      : '7d';

  const startDateMap: Record<Ga4Range, string> = {
    today: 'today',
    '7d': '6daysAgo',
    '30d': '29daysAgo',
    '90d': '89daysAgo',
  };

  const measurementId = resolveMeasurementId();
  const ga4Creds = resolveGa4Credentials();
  const emailConfigured = Boolean((process.env.RESEND_API_KEY || '').trim());

  if (!ga4Creds) {
    res.json({
      configured: false,
      measurementId,
      measurementIdConfigured: Boolean(measurementId),
      propertyIdConfigured: Boolean((process.env.GA4_PROPERTY_ID || '').trim()),
      serviceAccountConfigured: Boolean(
        (process.env.GA4_SERVICE_ACCOUNT_JSON || '').trim() ||
          ((process.env.GA4_CLIENT_EMAIL || '').trim() && (process.env.GA4_PRIVATE_KEY || '').trim()),
      ),
      emailConfigured,
      range,
      message:
        'Connect GA4_MEASUREMENT_ID, GA4_PROPERTY_ID, and GA4_SERVICE_ACCOUNT_JSON in server secrets to display live Google Analytics 4 traffic data.',
    });
    return;
  }

  try {
    const accessToken = await getGa4AccessToken(ga4Creds.clientEmail, ga4Creds.privateKey);
    const dateRange = { startDate: startDateMap[range], endDate: 'today' };

    const [summaryReport, dauWauMauReport, dailyReport, pagesReport, eventsReport] =
      await Promise.all([
        runGa4Report(ga4Creds.propertyId, accessToken, {
          dateRanges: [dateRange],
          metrics: [
            { name: 'totalUsers' },
            { name: 'newUsers' },
            { name: 'activeUsers' },
            { name: 'sessions' },
            { name: 'userEngagementDuration' },
            { name: 'screenPageViews' },
          ],
        }),
        runGa4Report(ga4Creds.propertyId, accessToken, {
          dateRanges: [{ startDate: 'today', endDate: 'today' }],
          metrics: [
            { name: 'active1DayUsers' },
            { name: 'active7DayUsers' },
            { name: 'active28DayUsers' },
          ],
        }),
        runGa4Report(ga4Creds.propertyId, accessToken, {
          dateRanges: [dateRange],
          dimensions: [{ name: 'date' }],
          metrics: [
            { name: 'activeUsers' },
            { name: 'newUsers' },
            { name: 'sessions' },
          ],
          orderBys: [{ dimension: { dimensionName: 'date' } }],
          limit: 95,
        }),
        runGa4Report(ga4Creds.propertyId, accessToken, {
          dateRanges: [dateRange],
          dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }],
          metrics: [{ name: 'screenPageViews' }, { name: 'totalUsers' }],
          orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
          limit: 12,
        }),
        runGa4Report(ga4Creds.propertyId, accessToken, {
          dateRanges: [dateRange],
          dimensions: [{ name: 'eventName' }],
          metrics: [{ name: 'eventCount' }, { name: 'totalUsers' }],
          orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
          limit: 15,
        }),
      ]);

    const sumRow = summaryReport.rows?.[0]?.metricValues ?? [];
    const totalUsers = Number(sumRow[0]?.value ?? 0);
    const newUsers = Number(sumRow[1]?.value ?? 0);
    const activeUsers = Number(sumRow[2]?.value ?? 0);
    const sessions = Number(sumRow[3]?.value ?? 0);
    const engagementSec = Number(sumRow[4]?.value ?? 0);
    const pageViews = Number(sumRow[5]?.value ?? 0);

    const activeRow = dauWauMauReport.rows?.[0]?.metricValues ?? [];
    const dau = Number(activeRow[0]?.value ?? 0);
    const wau = Number(activeRow[1]?.value ?? 0);
    const mau = Number(activeRow[2]?.value ?? 0);

    res.json({
      configured: true,
      measurementId,
      measurementIdConfigured: Boolean(measurementId),
      propertyIdConfigured: true,
      serviceAccountConfigured: true,
      emailConfigured,
      range,
      lastSyncedAt: new Date().toISOString(),
      kpis: {
        totalVisitors: totalUsers,
        newUsers,
        returningUsers: Math.max(0, totalUsers - newUsers),
        activeUsers,
        sessions,
        avgEngagementSec: activeUsers > 0 ? Math.round(engagementSec / activeUsers) : 0,
        pageViews,
        dau,
        wau,
        mau,
      },
      dailySeries: (dailyReport.rows ?? []).map((row) => {
        const rawDate = row.dimensionValues?.[0]?.value ?? '';
        const formattedDate =
          rawDate.length === 8
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
            : rawDate;
        return {
          date: formattedDate,
          activeUsers: Number(row.metricValues?.[0]?.value ?? 0),
          newUsers: Number(row.metricValues?.[1]?.value ?? 0),
          sessions: Number(row.metricValues?.[2]?.value ?? 0),
        };
      }),
      topPages: (pagesReport.rows ?? []).map((row) => ({
        path: row.dimensionValues?.[0]?.value ?? '/',
        title: row.dimensionValues?.[1]?.value ?? 'Page',
        views: Number(row.metricValues?.[0]?.value ?? 0),
        users: Number(row.metricValues?.[1]?.value ?? 0),
      })),
      topEvents: (eventsReport.rows ?? []).map((row) => ({
        eventName: row.dimensionValues?.[0]?.value ?? '',
        count: Number(row.metricValues?.[0]?.value ?? 0),
        users: Number(row.metricValues?.[1]?.value ?? 0),
      })),
    });
  } catch (err) {
    console.error('GA4 analytics error:', err instanceof Error ? err.message : err);
    res.status(502).json({
      configured: true,
      measurementId,
      measurementIdConfigured: Boolean(measurementId),
      propertyIdConfigured: true,
      serviceAccountConfigured: true,
      emailConfigured,
      range,
      error: 'Unable to fetch live data from the Google Analytics Data API. Verify service account Viewer access to your GA4 property.',
    });
  }
});

app.post('/api/maku/chat', async (req: Request, res: Response) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'MAKU is waiting for a Gemini API key. Configure GEMINI_API_KEY in Settings > Secrets and try again.',
    });
    return;
  }

  const body = req.body as {
    messages?: unknown;
    pageContext?: PageContextInput;
    accountContext?: unknown;
  };

  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    res.status(400).json({ error: 'Please send a message to MAKU.' });
    return;
  }

  const cleanedMessages: ChatTurnInput[] = [];
  for (const m of body.messages.slice(-18)) {
    if (!m || typeof m !== 'object') continue;
    const role = (m as { role?: unknown }).role;
    const text = clampStr((m as { text?: unknown }).text, 1500);
    if ((role === 'user' || role === 'model') && text) {
      cleanedMessages.push({ role, text });
    }
  }

  if (cleanedMessages.length === 0 || cleanedMessages[cleanedMessages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'A valid user prompt is required.' });
    return;
  }

  // Cryptographically verify Firebase Auth Bearer token before attaching personalised account context
  let verifiedAccountSummary = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseIdToken(token);
    if (verified) {
      verifiedAccountSummary = sanitizeAccountContext(body.accountContext, verified.uid);
    }
  }

  const systemInstruction = buildSystemInstruction(body.pageContext ?? {}, verifiedAccountSummary);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    const response = await generateWithRetry(ai, {
      model: 'gemini-4-hydrogen',
      contents: cleanedMessages.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description:
                'Friendly, clear, safety-conscious response from MAKU grounded strictly in TrailRail data. Use **bold** sparingly and - bullets where helpful.',
            },
            actionLinks: {
              type: Type.ARRAY,
              description: '0 to 3 helpful direct links to relevant TrailRail tools or trail pages.',
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  action: {
                    type: Type.STRING,
                    enum: [
                      'destination',
                      'trail-map',
                      'checklist',
                      'budget',
                      'community',
                      'dashboard',
                      'profile',
                    ],
                  },
                  destId: { type: Type.STRING },
                  dashboardTab: { type: Type.STRING },
                },
                required: ['label', 'action'],
              },
            },
            followUpSuggestions: {
              type: Type.ARRAY,
              description: '2 to 3 short follow-up questions the trekker can tap next.',
              items: { type: Type.STRING },
            },
          },
          required: ['reply', 'actionLinks', 'followUpSuggestions'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'MAKU returned an empty response. Please try asking again.' });
      return;
    }

    let parsed: {
      reply?: unknown;
      actionLinks?: unknown;
      followUpSuggestions?: unknown;
    } | null = null;
    try {
      parsed = JSON.parse(rawText) as {
        reply?: unknown;
        actionLinks?: unknown;
        followUpSuggestions?: unknown;
      };
    } catch {
      parsed = { reply: rawText };
    }

    const reply = clampStr(parsed.reply, 4000) || rawText;
    const actionLinks = sanitizeActionLinks(parsed.actionLinks);
    const followUpSuggestions = Array.isArray(parsed.followUpSuggestions)
      ? parsed.followUpSuggestions
          .slice(0, 3)
          .map((s) => clampStr(s, 72))
          .filter(Boolean)
      : [];

    res.json({
      reply,
      actionLinks,
      followUpSuggestions,
      personalised: Boolean(verifiedAccountSummary),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('MAKU Gemini error:', msg);
    if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error:
          'MAKU could not authenticate with the Gemini API. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error:
          'MAKU is taking a quick breather because the Gemini quota is temporarily busy. Please try again in a moment.',
      });
      return;
    }
    res.status(502).json({
      error: 'MAKU hit a trail signal snag reaching the AI service. Please try again shortly.',
    });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: hmrEnabled,
      },
      appType: 'spa',
    });
    app.get(['/', '/index.html', '/shared-checklist/*'], async (req: Request, res: Response, next) => {
      try {
        const rawHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const withGa = injectGa4HeadSnippet(transformed, resolveMeasurementId());
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(withGa);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req: Request, res: Response) => {
      const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
      const withGa = injectGa4HeadSnippet(rawHtml, resolveMeasurementId());
      res
        .status(200)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .setHeader('Cache-Control', 'no-cache')
        .send(withGa);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TrailRail server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
