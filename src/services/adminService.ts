import type { User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { isMapAdmin } from './trailMapsService';
import type { TrailAnalyticsEventName } from './analyticsService';
import type { CloudUserProfile } from './firestoreService';

export type SignupMethod = 'google' | 'password';
export type AccountStatus = 'active' | 'suspended';
export type NotificationEmailStatus = 'sent' | 'not_configured' | 'skipped' | 'error';
export type AnalyticsRange = 'today' | '7d' | '30d' | '90d';

export interface UserAccountRecord {
  uid: string;
  displayName: string;
  email: string;
  handle: string;
  avatarUrl?: string;
  signupMethod: SignupMethod;
  accountStatus: AccountStatus;
  lastLoginAtMs: number;
  createdAtMs: number;
}

export interface AdminNotificationRecord {
  id: string;
  userId: string;
  type: 'new_registration';
  userName: string;
  userEmail: string;
  signupMethod: SignupMethod;
  registeredAtIso: string;
  isRead: boolean;
  emailSent: boolean;
  emailStatus: NotificationEmailStatus;
  createdAtMs: number;
}

export interface AnalyticsEventRecord {
  id: string;
  actorUid: string;
  eventName: TrailAnalyticsEventName;
  destId: string;
  route: string;
  dayKey: string;
  createdAtMs: number;
}

export interface Ga4AnalyticsResponse {
  configured: boolean;
  measurementId: string;
  measurementIdConfigured: boolean;
  propertyIdConfigured: boolean;
  serviceAccountConfigured: boolean;
  emailConfigured: boolean;
  range: AnalyticsRange;
  lastSyncedAt?: string;
  message?: string;
  error?: string;
  kpis?: {
    totalVisitors: number;
    newUsers: number;
    returningUsers: number;
    activeUsers: number;
    sessions: number;
    avgEngagementSec: number;
    pageViews: number;
    dau: number;
    wau: number;
    mau: number;
  };
  dailySeries?: Array<{
    date: string;
    activeUsers: number;
    newUsers: number;
    sessions: number;
  }>;
  topPages?: Array<{
    path: string;
    title: string;
    views: number;
    users: number;
  }>;
  topEvents?: Array<{
    eventName: string;
    count: number;
    users: number;
  }>;
}

function toMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return 0;
}

function clamp(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function detectSignupMethod(firebaseUser: FirebaseUser): SignupMethod {
  const hasPassword = firebaseUser.providerData?.some((p) => p.providerId === 'password');
  return hasPassword ? 'password' : 'google';
}

const sessionDirectorySynced = new Set<string>();
const registrationDispatched = new Set<string>();

export async function syncUserDirectoryAndNotify(
  firebaseUser: FirebaseUser,
  profile: CloudUserProfile,
  isBrandNewAccount: boolean,
): Promise<void> {
  if (!firebaseUser.emailVerified || !firebaseUser.email) return;

  const uid = firebaseUser.uid;
  const accountRef = doc(db, 'userAccounts', uid);
  const signupMethod = detectSignupMethod(firebaseUser);
  const email = clamp(firebaseUser.email, 160);
  const displayName = clamp(profile.displayName || firebaseUser.displayName || 'Explorer', 60) || 'Explorer';
  const handle = clamp(profile.handle, 40) || '@explorer';
  const avatarUrl = clamp(profile.avatar, 80000);

  let accountExists = false;
  try {
    const accountSnap = await getDoc(accountRef);
    accountExists = accountSnap.exists();
  } catch {
    return;
  }

  if (!accountExists) {
    try {
      await setDoc(accountRef, {
        ownerId: uid,
        displayName,
        email,
        handle,
        avatarUrl,
        signupMethod,
        accountStatus: 'active',
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      return;
    }

    if (isBrandNewAccount && !registrationDispatched.has(uid)) {
      registrationDispatched.add(uid);
      const registeredAtIso = new Date().toISOString();
      let emailSent = false;
      let emailStatus: NotificationEmailStatus = 'not_configured';

      try {
        const idToken = await firebaseUser.getIdToken();
        const resp = await fetch('/api/notifications/new-registration', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            userName: displayName,
            signupMethod,
            registeredAtIso,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            sent?: boolean;
            status?: NotificationEmailStatus;
          };
          emailSent = Boolean(data.sent);
          emailStatus =
            data.status === 'sent' ||
            data.status === 'not_configured' ||
            data.status === 'skipped' ||
            data.status === 'error'
              ? data.status
              : 'not_configured';
        } else {
          emailStatus = 'error';
        }
      } catch {
        emailStatus = 'error';
      }

      // Create deterministic per-UID notification doc (rules guarantee only 1 creation per UID)
      const notifId = `reg_${uid}`;
      try {
        await setDoc(doc(db, 'adminNotifications', notifId), {
          userId: uid,
          type: 'new_registration',
          userName: displayName,
          userEmail: email,
          signupMethod,
          registeredAtIso,
          isRead: false,
          emailSent,
          emailStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Already exists or duplicate blocked securely by rules
      }
    }
    sessionDirectorySynced.add(uid);
    return;
  }

  // Update lastLoginAt once per browser tab session
  const sessionKey = `tm_login_synced_${uid}`;
  const alreadySyncedSession =
    sessionDirectorySynced.has(uid) ||
    (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionKey) === '1');

  if (!alreadySyncedSession) {
    sessionDirectorySynced.add(uid);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(sessionKey, '1');
      }
      await updateDoc(accountRef, {
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-critical login timestamp sync
    }
  }
}

export async function fetchAdminUserAccounts(): Promise<UserAccountRecord[]> {
  if (!isMapAdmin(auth.currentUser?.email) || !auth.currentUser?.emailVerified) {
    return [];
  }
  const path = 'userAccounts';
  try {
    const snap = await getDocs(query(collection(db, 'userAccounts'), limit(300)));
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: String(data.displayName ?? 'Explorer'),
        email: String(data.email ?? ''),
        handle: String(data.handle ?? '@explorer'),
        avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
        signupMethod: (data.signupMethod === 'password' ? 'password' : 'google') as SignupMethod,
        accountStatus: (data.accountStatus === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        lastLoginAtMs: toMs(data.lastLoginAt),
        createdAtMs: toMs(data.createdAt),
      } satisfies UserAccountRecord;
    });
    rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateAdminUserStatus(uid: string, accountStatus: AccountStatus): Promise<void> {
  const path = `userAccounts/${uid}`;
  try {
    await updateDoc(doc(db, 'userAccounts', uid), {
      accountStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminNotifications(): Promise<AdminNotificationRecord[]> {
  if (!isMapAdmin(auth.currentUser?.email) || !auth.currentUser?.emailVerified) {
    return [];
  }
  const path = 'adminNotifications';
  try {
    const snap = await getDocs(query(collection(db, 'adminNotifications'), limit(150)));
    const rows = snap.docs.map((d) => {
      const data = d.data();
      const rawStatus = String(data.emailStatus ?? 'not_configured');
      const emailStatus: NotificationEmailStatus =
        rawStatus === 'sent' ||
        rawStatus === 'not_configured' ||
        rawStatus === 'skipped' ||
        rawStatus === 'error'
          ? rawStatus
          : 'not_configured';
      return {
        id: d.id,
        userId: String(data.userId ?? ''),
        type: 'new_registration' as const,
        userName: String(data.userName ?? 'Explorer'),
        userEmail: String(data.userEmail ?? ''),
        signupMethod: (data.signupMethod === 'password' ? 'password' : 'google') as SignupMethod,
        registeredAtIso: String(data.registeredAtIso ?? ''),
        isRead: Boolean(data.isRead),
        emailSent: Boolean(data.emailSent),
        emailStatus,
        createdAtMs: toMs(data.createdAt),
      } satisfies AdminNotificationRecord;
    });
    rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markAdminNotificationRead(notifId: string, isRead: boolean): Promise<void> {
  const path = `adminNotifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'adminNotifications', notifId), {
      isRead,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllAdminNotificationsRead(notifIds: string[]): Promise<void> {
  if (notifIds.length === 0) return;
  const path = 'adminNotifications (mark all read)';
  try {
    const batch = writeBatch(db);
    for (const id of notifIds.slice(0, 100)) {
      batch.update(doc(db, 'adminNotifications', id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminFeatureEvents(): Promise<AnalyticsEventRecord[]> {
  if (!isMapAdmin(auth.currentUser?.email) || !auth.currentUser?.emailVerified) {
    return [];
  }
  const path = 'analyticsEvents';
  try {
    const snap = await getDocs(query(collection(db, 'analyticsEvents'), limit(500)));
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorUid: String(data.actorUid ?? ''),
        eventName: String(data.eventName ?? 'destination_view') as TrailAnalyticsEventName,
        destId: String(data.destId ?? ''),
        route: String(data.route ?? 'home'),
        dayKey: String(data.dayKey ?? ''),
        createdAtMs: toMs(data.createdAt),
      } satisfies AnalyticsEventRecord;
    });
    rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminGa4Analytics(
  range: AnalyticsRange,
): Promise<Ga4AnalyticsResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required.');
  }
  const token = await user.getIdToken();
  const resp = await fetch(`/api/admin/analytics?range=${encodeURIComponent(range)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await resp.json()) as Ga4AnalyticsResponse & { error?: string };
  if (!resp.ok && !data.error) {
    throw new Error(`Analytics request failed (${resp.status}).`);
  }
  return data;
}
