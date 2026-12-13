import { useCallback, useEffect, useMemo, useState } from 'react';
import { DESTINATIONS_BY_ID, type DestinationId } from '../../data/trailData';
import type { TrailAnalyticsEventName } from '../../services/analyticsService';
import {
  fetchAdminFeatureEvents,
  fetchAdminGa4Analytics,
  fetchAdminNotifications,
  fetchAdminUserAccounts,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  updateAdminUserStatus,
  type AccountStatus,
  type AdminNotificationRecord,
  type AnalyticsEventRecord,
  type AnalyticsRange,
  type Ga4AnalyticsResponse,
  type SignupMethod,
  type UserAccountRecord,
} from '../../services/adminService';
import { fetchPublicUserProfile, type CloudUserProfile } from '../../services/firestoreService';
import { UserAvatar } from '../UserAvatar';

interface AdminDashboardPanelProps {
  onUnreadCountChange?: (count: number) => void;
  onSelectDestination?: (destId: DestinationId) => void;
}

type AdminSection = 'analytics' | 'users' | 'notifications' | 'setup';
type UserSortKey = 'newest' | 'last-login' | 'name';

const RANGE_OPTIONS: Array<{ id: AnalyticsRange; label: string; days: number }> = [
  { id: 'today', label: 'Today', days: 1 },
  { id: '7d', label: 'Last 7 Days', days: 7 },
  { id: '30d', label: 'Last 30 Days', days: 30 },
  { id: '90d', label: 'Last 90 Days', days: 90 },
];

const FEATURE_LABELS: Record<TrailAnalyticsEventName, { label: string; icon: string }> = {
  destination_view: { label: 'Destination Pages', icon: 'landscape' },
  trail_map_view: { label: 'Trail Maps Viewed', icon: 'map' },
  trail_map_download: { label: 'Map Downloads (PNG/PDF/GPX)', icon: 'download' },
  weather_section_view: { label: 'Live Weather Checks', icon: 'partly_cloudy_day' },
  checklist_interaction: { label: 'Gear Checklists', icon: 'checklist' },
  budget_calculator_use: { label: 'Budget Calculator', icon: 'calculate' },
  maku_interaction: { label: 'MAKU AI Assistant', icon: 'forum' },
  destination_search: { label: 'Destination Searches', icon: 'search' },
  trip_planner_use: { label: 'Bucket List & Trip Plans', icon: 'bookmark_added' },
};

function formatDateTime(ms: number | string | undefined): string {
  if (!ms) return 'Not recorded';
  const date = typeof ms === 'number' ? new Date(ms) : new Date(ms);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDay(dateKey: string): string {
  if (!dateKey || dateKey.length < 10) return dateKey;
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatDurationSeconds(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '0s';
  const mins = Math.floor(totalSec / 60);
  const secs = Math.round(totalSec % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function toLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDayBuckets(days: number): string[] {
  const buckets: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    buckets.push(toLocalDayKey(d.getTime()));
  }
  return buckets;
}

export function AdminDashboardPanel({
  onUnreadCountChange,
  onSelectDestination,
}: AdminDashboardPanelProps) {
  const [section, setSection] = useState<AdminSection>('analytics');
  const [range, setRange] = useState<AnalyticsRange>('7d');

  // Data states
  const [users, setUsers] = useState<UserAccountRecord[]>([]);
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>([]);
  const [events, setEvents] = useState<AnalyticsEventRecord[]>([]);
  const [ga4, setGa4] = useState<Ga4AnalyticsResponse | null>(null);

  const [loadingCore, setLoadingCore] = useState(true);
  const [loadingGa4, setLoadingGa4] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // User management filters
  const [userSearch, setUserSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | SignupMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [sortBy, setSortBy] = useState<UserSortKey>('newest');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // User profile inspection modal
  const [inspectedUser, setInspectedUser] = useState<UserAccountRecord | null>(null);
  const [inspectedPublic, setInspectedPublic] = useState<CloudUserProfile | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(false);

  const loadCoreData = useCallback(async () => {
    setLoadingCore(true);
    setErrorMsg(null);
    try {
      const [userRows, notifRows, eventRows] = await Promise.all([
        fetchAdminUserAccounts(),
        fetchAdminNotifications(),
        fetchAdminFeatureEvents(),
      ]);
      setUsers(userRows);
      setNotifications(notifRows);
      setEvents(eventRows);
      const unread = notifRows.filter((n) => !n.isRead).length;
      onUnreadCountChange?.(unread);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not load admin dashboard records.',
      );
    } finally {
      setLoadingCore(false);
    }
  }, [onUnreadCountChange]);

  const loadGa4 = useCallback(async (selectedRange: AnalyticsRange) => {
    setLoadingGa4(true);
    try {
      const res = await fetchAdminGa4Analytics(selectedRange);
      setGa4(res);
    } catch (err) {
      setGa4({
        configured: false,
        measurementId: '',
        measurementIdConfigured: false,
        propertyIdConfigured: false,
        serviceAccountConfigured: false,
        emailConfigured: false,
        range: selectedRange,
        error: err instanceof Error ? err.message : 'Unable to reach analytics endpoint.',
      });
    } finally {
      setLoadingGa4(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    void loadGa4(range);
  }, [range, loadGa4]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  useEffect(() => {
    onUnreadCountChange?.(unreadCount);
  }, [unreadCount, onUnreadCountChange]);

  const rangeMeta = useMemo(
    () => RANGE_OPTIONS.find((r) => r.id === range) ?? RANGE_OPTIONS[1],
    [range],
  );

  const rangeStartMs = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (rangeMeta.days - 1));
    return start.getTime();
  }, [rangeMeta.days]);

  // Real Firestore member DAU / WAU / MAU & growth metrics
  const memberMetrics = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekStart = todayStart - 6 * 86_400_000;
    const monthStart = todayStart - 29 * 86_400_000;

    const dauSet = new Set<string>();
    const wauSet = new Set<string>();
    const mauSet = new Set<string>();

    for (const u of users) {
      const activityMs = Math.max(u.lastLoginAtMs, u.createdAtMs);
      if (activityMs >= todayStart) dauSet.add(u.uid);
      if (activityMs >= weekStart) wauSet.add(u.uid);
      if (activityMs >= monthStart) mauSet.add(u.uid);
    }
    for (const ev of events) {
      if (ev.createdAtMs >= todayStart) dauSet.add(ev.actorUid);
      if (ev.createdAtMs >= weekStart) wauSet.add(ev.actorUid);
      if (ev.createdAtMs >= monthStart) mauSet.add(ev.actorUid);
    }

    const newInRange = users.filter((u) => u.createdAtMs >= rangeStartMs).length;
    const googleCount = users.filter((u) => u.signupMethod === 'google').length;
    const passwordCount = users.filter((u) => u.signupMethod === 'password').length;

    return {
      totalUsers: users.length,
      newInRange,
      googleCount,
      passwordCount,
      dau: dauSet.size,
      wau: wauSet.size,
      mau: mauSet.size,
    };
  }, [users, events, rangeStartMs]);

  // User growth daily buckets for chart
  const userGrowthBuckets = useMemo(() => {
    const bucketDays = buildDayBuckets(rangeMeta.days);
    const countsByDay = new Map<string, number>();
    for (const key of bucketDays) countsByDay.set(key, 0);
    for (const u of users) {
      if (u.createdAtMs <= 0) continue;
      const key = toLocalDayKey(u.createdAtMs);
      if (countsByDay.has(key)) {
        countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
      }
    }
    const rows = bucketDays.map((day) => ({
      day,
      count: countsByDay.get(day) ?? 0,
    }));
    // Group into ~12–15 bars when viewing 30d/90d so labels stay legible
    if (rows.length > 18) {
      const step = Math.ceil(rows.length / 15);
      const grouped: Array<{ day: string; count: number }> = [];
      for (let i = 0; i < rows.length; i += step) {
        const slice = rows.slice(i, i + step);
        grouped.push({
          day: slice[0].day,
          count: slice.reduce((acc, s) => acc + s.count, 0),
        });
      }
      return grouped;
    }
    return rows;
  }, [users, rangeMeta.days]);

  // Feature breakdown from Firestore telemetry events (+ GA4 event counts if connected)
  const featureStats = useMemo(() => {
    const counts = new Map<TrailAnalyticsEventName, { count: number; users: Set<string> }>();
    for (const key of Object.keys(FEATURE_LABELS) as TrailAnalyticsEventName[]) {
      counts.set(key, { count: 0, users: new Set() });
    }
    for (const ev of events) {
      if (ev.createdAtMs > 0 && ev.createdAtMs < rangeStartMs) continue;
      const entry = counts.get(ev.eventName);
      if (entry) {
        entry.count += 1;
        entry.users.add(ev.actorUid);
      }
    }

    const ga4Map = new Map<string, { count: number; users: number }>();
    for (const row of ga4?.topEvents ?? []) {
      ga4Map.set(row.eventName, { count: row.count, users: row.users });
    }

    const list = (Object.keys(FEATURE_LABELS) as TrailAnalyticsEventName[]).map((key) => {
      const local = counts.get(key)!;
      const ga4Row = ga4Map.get(key);
      const count = ga4?.configured && ga4Row ? Math.max(ga4Row.count, local.count) : local.count;
      const uniqueUsers =
        ga4?.configured && ga4Row ? Math.max(ga4Row.users, local.users.size) : local.users.size;
      return {
        key,
        label: FEATURE_LABELS[key].label,
        icon: FEATURE_LABELS[key].icon,
        count,
        uniqueUsers,
      };
    });
    list.sort((a, b) => b.count - a.count);
    return list;
  }, [events, rangeStartMs, ga4]);

  // Popular destinations from Firestore events (+ GA4 destination page hits when connected)
  const popularDestinations = useMemo(() => {
    const destMap = new Map<
      string,
      { destId: string; name: string; views: number; mapViews: number; downloads: number }
    >();

    const ensureDest = (destId: string) => {
      const cleanId = destId.trim();
      if (!cleanId) return null;
      const existing = destMap.get(cleanId);
      if (existing) return existing;
      const catalog = Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, cleanId)
        ? DESTINATIONS_BY_ID[cleanId as DestinationId]
        : null;
      const created = {
        destId: cleanId,
        name: catalog ? catalog.name : cleanId.replace(/[-_]+/g, ' '),
        views: 0,
        mapViews: 0,
        downloads: 0,
      };
      destMap.set(cleanId, created);
      return created;
    };

    for (const ev of events) {
      if (ev.createdAtMs > 0 && ev.createdAtMs < rangeStartMs) continue;
      if (!ev.destId) continue;
      const row = ensureDest(ev.destId);
      if (!row) continue;
      if (ev.eventName === 'destination_view') row.views += 1;
      else if (ev.eventName === 'trail_map_view') row.mapViews += 1;
      else if (ev.eventName === 'trail_map_download') row.downloads += 1;
      else row.views += 1;
    }

    for (const page of ga4?.topPages ?? []) {
      const match = /destination\/([a-zA-Z0-9_-]+)/.exec(page.path);
      if (match) {
        const row = ensureDest(match[1]);
        if (row) {
          row.views = Math.max(row.views, page.views);
        }
      }
    }

    return Array.from(destMap.values()).sort(
      (a, b) => b.views + b.mapViews - (a.views + a.mapViews),
    );
  }, [events, rangeStartMs, ga4]);

  // Activity chart series (GA4 dailySeries when configured, otherwise Firestore analyticsEvents)
  const activityChartSeries = useMemo(() => {
    if (ga4?.configured && ga4.dailySeries && ga4.dailySeries.length > 0) {
      return {
        source: 'ga4' as const,
        points: ga4.dailySeries.slice(-15).map((d) => ({
          label: formatShortDay(d.date),
          primary: d.activeUsers,
          secondary: d.sessions,
        })),
      };
    }

    const bucketDays = buildDayBuckets(rangeMeta.days);
    const countsByDay = new Map<string, { count: number; users: Set<string> }>();
    for (const key of bucketDays) countsByDay.set(key, { count: 0, users: new Set() });

    for (const ev of events) {
      const bucket = countsByDay.get(ev.dayKey);
      if (bucket) {
        bucket.count += 1;
        bucket.users.add(ev.actorUid);
      }
    }
    const raw = bucketDays.map((key) => ({
      label: formatShortDay(key),
      primary: countsByDay.get(key)?.users.size ?? 0,
      secondary: countsByDay.get(key)?.count ?? 0,
    }));

    if (raw.length > 15) {
      const step = Math.ceil(raw.length / 15);
      const compact: typeof raw = [];
      for (let i = 0; i < raw.length; i += step) {
        const slice = raw.slice(i, i + step);
        compact.push({
          label: slice[0].label,
          primary: slice.reduce((a, b) => a + b.primary, 0),
          secondary: slice.reduce((a, b) => a + b.secondary, 0),
        });
      }
      return { source: 'firestore' as const, points: compact };
    }

    return { source: 'firestore' as const, points: raw };
  }, [ga4, events, rangeMeta.days]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = users.filter((u) => {
      if (methodFilter !== 'all' && u.signupMethod !== methodFilter) return false;
      if (statusFilter !== 'all' && u.accountStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'last-login') {
      list.sort((a, b) => b.lastLoginAtMs - a.lastLoginAtMs);
    } else if (sortBy === 'name') {
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
    } else {
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    return list;
  }, [users, userSearch, methodFilter, statusFilter, sortBy]);

  const handleToggleUserStatus = async (user: UserAccountRecord) => {
    const nextStatus: AccountStatus = user.accountStatus === 'active' ? 'suspended' : 'active';
    setBusyUid(user.uid);
    try {
      await updateAdminUserStatus(user.uid, nextStatus);
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, accountStatus: nextStatus } : u)),
      );
      if (inspectedUser?.uid === user.uid) {
        setInspectedUser({ ...inspectedUser, accountStatus: nextStatus });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update user status.');
    } finally {
      setBusyUid(null);
    }
  };

  const openUserInspector = async (user: UserAccountRecord) => {
    setInspectedUser(user);
    setInspectedPublic(null);
    setLoadingPublic(true);
    try {
      const pub = await fetchPublicUserProfile(user.uid);
      setInspectedPublic(pub);
    } catch {
      setInspectedPublic(null);
    } finally {
      setLoadingPublic(false);
    }
  };

  const handleToggleNotificationRead = async (notif: AdminNotificationRecord) => {
    const nextRead = !notif.isRead;
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, isRead: nextRead } : n)),
    );
    try {
      await markAdminNotificationRead(notif.id, nextRead);
    } catch {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: notif.isRead } : n)),
      );
    }
  };

  const handleMarkAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await markAllAdminNotificationsRead(unreadIds);
    } catch {
      void loadCoreData();
    }
  };

  const maxGrowth = Math.max(1, ...userGrowthBuckets.map((b) => b.count));
  const maxActivity = Math.max(
    1,
    ...activityChartSeries.points.map((p) => Math.max(p.primary, p.secondary)),
  );
  const maxFeatureCount = Math.max(1, ...featureStats.map((f) => f.count));

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Admin Header */}
      <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-body text-label-sm text-primary uppercase tracking-wider">
              Owner Admin Console
            </span>
            <span
              className={`px-2 py-0.5 rounded-md font-body text-label-sm ${
                ga4?.configured
                  ? 'bg-primary text-on-primary'
                  : 'bg-secondary-container text-on-secondary-container'
              }`}
            >
              {ga4?.configured ? 'GA4 Live Connected' : 'GA4 Reporting Pending'}
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-on-surface mt-1">
            User Management, Notifications &amp; Live Analytics
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Monitor member registrations, GA4 website traffic, feature adoption, and delivery alerts
            in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {/* Date Window Switcher */}
          <div
            className="inline-flex rounded-md bg-surface-container-lowest border border-outline-variant p-1"
            role="group"
            aria-label="Analytics time range"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRange(opt.id)}
                  className={`px-2.5 py-1.5 rounded-sm font-body text-label-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              void loadCoreData();
              void loadGa4(range);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary font-body text-label-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              refresh
            </span>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center gap-gutter-xs border-b border-outline-variant pb-gutter-sm">
        {(
          [
            { id: 'analytics', label: 'Analytics & Insights', icon: 'monitoring' },
            {
              id: 'users',
              label: `Users Directory (${users.length})`,
              icon: 'group',
            },
            {
              id: 'notifications',
              label: `Notifications${unreadCount > 0 ? ` (${unreadCount} new)` : ` (${notifications.length})`}`,
              icon: 'notifications',
            },
            { id: 'setup', label: 'GA4 & Email Setup', icon: 'settings_applications' },
          ] as Array<{ id: AdminSection; label: string; icon: string }>
        ).map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md font-body text-label-lg transition-colors cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-md bg-error/10 border border-error/40 text-error px-gutter-md py-3 font-body text-body-sm"
        >
          {errorMsg}
        </div>
      )}

      {/* SECTION 1: ANALYTICS & INSIGHTS */}
      {section === 'analytics' && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Honest GA4 Configuration Notice when Data API is not connected */}
          {!loadingGa4 && (!ga4?.configured || ga4.error) && (
            <div className="rounded-lg bg-secondary-container/60 border border-outline-variant p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="flex items-start gap-3">
                <span
                  className="material-symbols-outlined text-secondary text-2xl shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  analytics
                </span>
                <div>
                  <h3 className="font-headline text-title-md text-on-surface">
                    {ga4?.error
                      ? 'GA4 Reporting Connection Issue'
                      : 'Connect Google Analytics 4 Reporting for Full Site Visitor Traffic'}
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    {ga4?.error ||
                      ga4?.message ||
                      'Live registered member metrics below come from Firestore. Connect GA4_MEASUREMENT_ID, GA4_PROPERTY_ID, and GA4_SERVICE_ACCOUNT_JSON to stream live anonymous visitors, sessions, and engagement time.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSection('setup')}
                className="shrink-0 px-3.5 py-2 rounded-md bg-primary text-on-primary font-body text-label-sm hover:bg-primary-container cursor-pointer"
              >
                View Setup Checklist
              </button>
            </div>
          )}

          {/* Overview KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg">
              <span className="font-body text-label-sm text-on-surface-variant">
                Total Registered Users
              </span>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {loadingCore ? '—' : memberMetrics.totalUsers}
              </p>
              <span className="font-body text-body-sm text-primary">
                +{memberMetrics.newInRange} in {rangeMeta.label.toLowerCase()} •{' '}
                {memberMetrics.googleCount} Google / {memberMetrics.passwordCount} Email
              </span>
            </article>

            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg">
              <span className="font-body text-label-sm text-on-surface-variant">
                {ga4?.configured && ga4.kpis ? 'GA4 Active Users (DAU / WAU / MAU)' : 'Member Active Users (DAU / WAU / MAU)'}
              </span>
              <p className="font-headline text-headline-lg text-primary tabular-nums mt-1">
                {ga4?.configured && ga4.kpis
                  ? `${ga4.kpis.dau} / ${ga4.kpis.wau} / ${ga4.kpis.mau}`
                  : `${memberMetrics.dau} / ${memberMetrics.wau} / ${memberMetrics.mau}`}
              </p>
              <span className="font-body text-body-sm text-on-surface-variant">
                {ga4?.configured && ga4.kpis
                  ? `Members: ${memberMetrics.dau} / ${memberMetrics.wau} / ${memberMetrics.mau}`
                  : '1-day / 7-day / 30-day verified members'}
              </span>
            </article>

            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg">
              <span className="font-body text-label-sm text-on-surface-variant">
                Website Visitors &amp; Sessions ({rangeMeta.label})
              </span>
              {loadingGa4 ? (
                <p className="font-headline text-headline-lg text-on-surface-variant mt-1">…</p>
              ) : ga4?.configured && ga4.kpis ? (
                <>
                  <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                    {ga4.kpis.totalVisitors.toLocaleString('en-IN')}
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {ga4.kpis.newUsers} new • {ga4.kpis.returningUsers} returning •{' '}
                    {ga4.kpis.sessions} sessions
                  </span>
                </>
              ) : (
                <>
                  <p className="font-headline text-title-md text-on-surface-variant mt-2">
                    GA4 Not Connected
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Connect GA4 Data API for visitor traffic
                  </span>
                </>
              )}
            </article>

            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg">
              <span className="font-body text-label-sm text-on-surface-variant">
                Avg Engagement &amp; Alerts
              </span>
              {ga4?.configured && ga4.kpis ? (
                <>
                  <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                    {formatDurationSeconds(ga4.kpis.avgEngagementSec)}
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {ga4.kpis.pageViews.toLocaleString('en-IN')} views • {unreadCount} unread alert
                    {unreadCount === 1 ? '' : 's'}
                  </span>
                </>
              ) : (
                <>
                  <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                    {unreadCount}
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Unread registration alert{unreadCount === 1 ? '' : 's'} ({notifications.length}{' '}
                    total)
                  </span>
                </>
              )}
            </article>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            {/* User Growth Bar Chart */}
            <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    User Growth ({rangeMeta.label})
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Verified account registrations recorded in Firestore
                  </p>
                </div>
                <span className="font-mono text-label-sm text-primary tabular-nums">
                  {memberMetrics.newInRange} signups
                </span>
              </div>

              <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-outline-variant pb-2">
                {userGrowthBuckets.map((b) => {
                  const pct = Math.max(4, Math.round((b.count / maxGrowth) * 100));
                  return (
                    <div
                      key={b.day}
                      className="flex-1 flex flex-col items-center justify-end gap-1 h-full group"
                      title={`${formatShortDay(b.day)}: ${b.count} registrations`}
                    >
                      <span className="font-mono text-[10px] text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                        {b.count}
                      </span>
                      <div
                        className={`w-full max-w-[28px] rounded-t-sm transition-all ${
                          b.count > 0 ? 'bg-primary' : 'bg-surface-container'
                        }`}
                        style={{ height: `${b.count > 0 ? pct : 6}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
                <span>
                  {userGrowthBuckets[0] ? formatShortDay(userGrowthBuckets[0].day) : ''}
                </span>
                <span>
                  {userGrowthBuckets[userGrowthBuckets.length - 1]
                    ? formatShortDay(userGrowthBuckets[userGrowthBuckets.length - 1].day)
                    : ''}
                </span>
              </div>
            </section>

            {/* Activity & Feature Events Chart */}
            <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    {activityChartSeries.source === 'ga4'
                      ? 'GA4 Daily Sessions & Active Visitors'
                      : 'Member Activity & Feature Events'}
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {activityChartSeries.source === 'ga4'
                      ? 'Live daily visitor activity from Google Analytics 4'
                      : 'Tracked interactions recorded by TrailMate members'}
                  </p>
                </div>
                <span className="font-mono text-label-sm text-secondary tabular-nums">
                  {activityChartSeries.source === 'ga4' ? 'Live GA4' : `${events.length} events`}
                </span>
              </div>

              <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-outline-variant pb-2">
                {activityChartSeries.points.map((pt, idx) => {
                  const secHeight = Math.max(4, Math.round((pt.secondary / maxActivity) * 100));
                  return (
                    <div
                      key={`${pt.label}-${idx}`}
                      className="flex-1 flex flex-col items-center justify-end gap-1 h-full group"
                      title={`${pt.label}: ${pt.primary} active users, ${pt.secondary} ${
                        activityChartSeries.source === 'ga4' ? 'sessions' : 'events'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                        {pt.secondary}
                      </span>
                      <div
                        className={`w-full max-w-[28px] rounded-t-sm transition-all ${
                          pt.secondary > 0 ? 'bg-secondary' : 'bg-surface-container'
                        }`}
                        style={{ height: `${pt.secondary > 0 ? secHeight : 6}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant">
                <span>{activityChartSeries.points[0]?.label ?? ''}</span>
                <span>
                  {activityChartSeries.points[activityChartSeries.points.length - 1]?.label ?? ''}
                </span>
              </div>
            </section>
          </div>

          {/* Popular Destinations + Most Used Features */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            {/* Popular Destinations */}
            <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Most Popular Destinations
                </h3>
                <span className="font-body text-label-sm text-on-surface-variant">
                  {rangeMeta.label}
                </span>
              </div>
              {popularDestinations.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant py-6 text-center">
                  No destination traffic recorded for this range yet. As explorers view routes and
                  trail maps, real view counts will appear here.
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {popularDestinations.slice(0, 8).map((dest, idx) => (
                    <li
                      key={dest.destId}
                      className="flex items-center justify-between gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-surface-container text-on-surface-variant font-mono text-label-sm inline-flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          {onSelectDestination &&
                          Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, dest.destId) ? (
                            <button
                              type="button"
                              onClick={() => onSelectDestination(dest.destId as DestinationId)}
                              className="font-body text-title-md text-on-surface hover:text-primary truncate cursor-pointer text-left"
                            >
                              {dest.name}
                            </button>
                          ) : (
                            <p className="font-body text-title-md text-on-surface truncate">
                              {dest.name}
                            </p>
                          )}
                          <p className="font-body text-label-sm text-on-surface-variant">
                            {dest.mapViews} map views • {dest.downloads} downloads
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-label-lg text-primary tabular-nums shrink-0">
                        {dest.views} views
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Most Used Features */}
            <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Most Frequently Used Features
                </h3>
                <span className="font-body text-label-sm text-on-surface-variant">
                  Real Event Telemetry
                </span>
              </div>
              <ul className="flex flex-col gap-3">
                {featureStats.map((feat) => {
                  const pct =
                    feat.count === 0 ? 0 : Math.max(6, Math.round((feat.count / maxFeatureCount) * 100));
                  return (
                    <li key={feat.key} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-on-surface">
                          <span
                            className="material-symbols-outlined text-base text-primary"
                            aria-hidden="true"
                          >
                            {feat.icon}
                          </span>
                          <span>{feat.label}</span>
                        </span>
                        <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                          {feat.count} ({feat.uniqueUsers} user{feat.uniqueUsers === 1 ? '' : 's'})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 2: USER MANAGEMENT */}
      {section === 'users' && (
        <div className="flex flex-col gap-gutter-md">
          {/* Search & Filters */}
          <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-on-surface-variant">Search Users</span>
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Name, email or @handle…"
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-on-surface-variant">Signup Method</span>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as 'all' | SignupMethod)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
              >
                <option value="all">All Methods ({users.length})</option>
                <option value="google">Google ({memberMetrics.googleCount})</option>
                <option value="password">Email / Password ({memberMetrics.passwordCount})</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-on-surface-variant">Account Status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-on-surface-variant">Sort History</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as UserSortKey)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
              >
                <option value="newest">Newest Registration</option>
                <option value="last-login">Recent Login</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </label>
          </div>

          {/* Registered Users Table */}
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden">
            {loadingCore ? (
              <p className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                Loading registered members…
              </p>
            ) : filteredUsers.length === 0 ? (
              <p className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No registered users match the active filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant font-body text-label-sm text-on-surface-variant">
                      <th className="py-3 px-4">Explorer</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Signup Method</th>
                      <th className="py-3 px-4">Registered</th>
                      <th className="py-3 px-4">Last Login</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/70 font-body text-body-sm">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-surface-container-low/50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar src={u.avatarUrl} name={u.displayName} size="sm" />
                            <div className="min-w-0">
                              <p className="font-body text-label-lg text-on-surface truncate">
                                {u.displayName}
                              </p>
                              <p className="font-mono text-label-sm text-on-surface-variant truncate">
                                {u.handle}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-on-surface break-all">{u.email}</td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-container text-on-surface text-label-sm">
                            {u.signupMethod === 'password' ? 'Email / Password' : 'Google'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                          {formatDateTime(u.createdAtMs)}
                        </td>
                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                          {formatDateTime(u.lastLoginAtMs)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-md text-label-sm font-medium ${
                              u.accountStatus === 'active'
                                ? 'bg-primary/15 text-primary'
                                : 'bg-error/15 text-error'
                            }`}
                          >
                            {u.accountStatus === 'active' ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void openUserInspector(u)}
                              className="px-2.5 py-1 rounded-md border border-outline-variant bg-surface text-on-surface hover:border-primary text-label-sm cursor-pointer"
                            >
                              Profile
                            </button>
                            <button
                              type="button"
                              disabled={busyUid === u.uid}
                              onClick={() => void handleToggleUserStatus(u)}
                              className="px-2.5 py-1 rounded-md border border-outline-variant bg-surface text-on-surface-variant hover:text-error disabled:opacity-50 text-label-sm cursor-pointer"
                            >
                              {u.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: ADMIN NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-headline-sm text-on-surface">
                Registration Notification Centre
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Every new verified registration creates one deduplicated alert here and triggers an
                admin email.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-primary text-on-primary text-label-sm hover:bg-primary-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  done_all
                </span>
                <span>Mark All Read</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-xl text-center">
              <p className="font-body text-title-md text-on-surface">
                No new registration alerts yet
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                When new users complete registration on TrailMate, alerts will appear here
                automatically.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-gutter-sm">
              {notifications.map((notif) => (
                <li
                  key={notif.id}
                  className={`rounded-lg border p-gutter-md flex flex-col md:flex-row md:items-center justify-between gap-gutter-md ${
                    notif.isRead
                      ? 'bg-surface-container-lowest border-outline-variant'
                      : 'bg-secondary-container/35 border-primary/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 ${
                        notif.isRead
                          ? 'bg-surface-container text-on-surface-variant'
                          : 'bg-primary text-on-primary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        person_add
                      </span>
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-body text-title-md text-on-surface">
                          {notif.userName}
                        </span>
                        {!notif.isRead && (
                          <span className="px-2 py-0.5 rounded-md bg-primary text-on-primary font-body text-[11px]">
                            New
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-body text-[11px]">
                          {notif.signupMethod === 'password' ? 'Email / Password' : 'Google'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-body text-[11px] ${
                            notif.emailStatus === 'sent'
                              ? 'bg-primary/15 text-primary'
                              : 'bg-secondary-container text-on-secondary-container'
                          }`}
                        >
                          {notif.emailStatus === 'sent'
                            ? 'Email Sent'
                            : notif.emailStatus === 'not_configured'
                              ? 'Email Key Not Set'
                              : notif.emailStatus === 'skipped'
                                ? 'Dedup Skipped'
                                : 'Email Delivery Failed'}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-on-surface">{notif.userEmail}</p>
                      <p className="font-body text-label-sm text-on-surface-variant">
                        Registered: {formatDateTime(notif.createdAtMs || notif.registeredAtIso)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleNotificationRead(notif)}
                      className="px-3 py-1.5 rounded-md border border-outline-variant bg-surface text-on-surface hover:border-primary font-body text-label-sm cursor-pointer"
                    >
                      {notif.isRead ? 'Mark Unread' : 'Mark Read'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SECTION 4: SETUP & CONNECTIONS STATUS */}
      {section === 'setup' && (
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div>
            <h3 className="font-headline text-headline-sm text-on-surface">
              Google Analytics 4 &amp; Email Service Configuration
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Store sensitive keys in AI Studio Secrets or environment variables—never expose API
              secrets in browser code.
            </p>
          </div>

          <ul className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <li className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex items-start justify-between gap-3">
              <div>
                <p className="font-body text-label-lg text-on-surface">GA4 Measurement ID</p>
                <p className="font-mono text-label-sm text-on-surface-variant mt-0.5">
                  GA4_MEASUREMENT_ID (e.g. G-XXXXXXXXXX)
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Enables client-side page views and feature usage tracking via Google Tag.
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md font-body text-label-sm shrink-0 ${
                  ga4?.measurementIdConfigured
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {ga4?.measurementIdConfigured ? 'Configured' : 'Missing'}
              </span>
            </li>

            <li className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex items-start justify-between gap-3">
              <div>
                <p className="font-body text-label-lg text-on-surface">
                  GA4 Property ID &amp; Service Account
                </p>
                <p className="font-mono text-label-sm text-on-surface-variant mt-0.5">
                  GA4_PROPERTY_ID + GA4_SERVICE_ACCOUNT_JSON
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Server-side credentials (with GA4 Viewer role) powering DAU, WAU, MAU, visitors,
                  and sessions.
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md font-body text-label-sm shrink-0 ${
                  ga4?.propertyIdConfigured && ga4?.serviceAccountConfigured
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {ga4?.propertyIdConfigured && ga4?.serviceAccountConfigured
                  ? 'Configured'
                  : 'Missing'}
              </span>
            </li>

            <li className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex items-start justify-between gap-3">
              <div>
                <p className="font-body text-label-lg text-on-surface">
                  Registration Alert Email Service
                </p>
                <p className="font-mono text-label-sm text-on-surface-variant mt-0.5">
                  RESEND_API_KEY + ADMIN_NOTIFICATION_EMAIL
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Sends immediate administrator emails when a new verified user registers.
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md font-body text-label-sm shrink-0 ${
                  ga4?.emailConfigured
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {ga4?.emailConfigured ? 'Configured' : 'Missing'}
              </span>
            </li>

            <li className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex items-start justify-between gap-3">
              <div>
                <p className="font-body text-label-lg text-on-surface">
                  Firestore Security &amp; RBAC
                </p>
                <p className="font-mono text-label-sm text-on-surface-variant mt-0.5">
                  connect.sandipbiswas@gmail.com
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Admin directory, notifications, and analytics endpoints enforce verified server
                  and Firestore token checks.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-md font-body text-label-sm shrink-0 bg-primary text-on-primary">
                Enforced
              </span>
            </li>
          </ul>
        </div>
      )}

      {/* INDIVIDUAL USER PROFILE MODAL */}
      {inspectedUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`User profile for ${inspectedUser.displayName}`}
          className="fixed inset-0 z-50 bg-deep-charcoal/70 flex items-center justify-center p-gutter-md"
          onClick={() => setInspectedUser(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={inspectedUser.avatarUrl}
                  name={inspectedUser.displayName}
                  size="lg"
                />
                <div>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    {inspectedUser.displayName}
                  </h3>
                  <p className="font-mono text-label-sm text-on-surface-variant">
                    {inspectedUser.handle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                aria-label="Close profile dialog"
                className="w-8 h-8 rounded-md border border-outline-variant inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md bg-surface-container-low border border-outline-variant p-gutter-md font-body text-body-sm">
              <div>
                <dt className="text-label-sm text-on-surface-variant">Email</dt>
                <dd className="text-on-surface break-all font-medium">{inspectedUser.email}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant">Signup Method</dt>
                <dd className="text-on-surface font-medium">
                  {inspectedUser.signupMethod === 'password' ? 'Email / Password' : 'Google'}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant">Registered On</dt>
                <dd className="text-on-surface">{formatDateTime(inspectedUser.createdAtMs)}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant">Last Login</dt>
                <dd className="text-on-surface">{formatDateTime(inspectedUser.lastLoginAtMs)}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant">Account Status</dt>
                <dd className="text-on-surface font-medium capitalize">
                  {inspectedUser.accountStatus}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-on-surface-variant">Firebase UID</dt>
                <dd className="font-mono text-xs text-on-surface-variant break-all">
                  {inspectedUser.uid}
                </dd>
              </div>
            </dl>

            <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md">
              <p className="font-body text-label-sm text-on-surface-variant uppercase tracking-wider mb-2">
                Explorer Activity Summary
              </p>
              {loadingPublic ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Loading explorer activity…
                </p>
              ) : inspectedPublic ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded bg-surface-container-lowest p-2 border border-outline-variant/60">
                    <p className="font-headline text-title-lg text-on-surface tabular-nums">
                      {inspectedPublic.savedCount}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant">Bucket List</p>
                  </div>
                  <div className="rounded bg-surface-container-lowest p-2 border border-outline-variant/60">
                    <p className="font-headline text-title-lg text-primary tabular-nums">
                      {inspectedPublic.completedCount}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant">Completed</p>
                  </div>
                  <div className="rounded bg-surface-container-lowest p-2 border border-outline-variant/60">
                    <p className="font-headline text-title-lg text-on-surface tabular-nums">
                      {inspectedPublic.checklistCount}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant">Checklists</p>
                  </div>
                </div>
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Public profile details are hidden by the user&apos;s privacy settings.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
