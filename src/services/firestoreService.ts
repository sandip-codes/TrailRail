import type { User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  createChecklistFromDestination,
  normalizeChecklistItems,
  normalizeHandle,
  type BucketCategory,
  type BucketListItem,
  type BucketStatus,
  type TrekChecklist,
  type UserProfile,
} from '../data/accountStore';
import {
  DESTINATIONS_BY_ID,
  INITIAL_STORIES,
  type ChecklistItem,
  type ChecklistTemplateKey,
  type CommunityStory,
  type DestinationId,
  type DifficultyLevel,
  type PostComment,
} from '../data/trailData';

export interface CloudUserProfile extends UserProfile {
  completedCount: number;
  savedCount: number;
  checklistCount: number;
}

export interface CloudPost extends CommunityStory {
  isCloud: boolean;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  commentsLoaded: boolean;
  createdAtMs: number;
}

const VALID_STATES = new Set([
  'West Bengal',
  'Sikkim',
  'Himachal Pradesh',
  'Uttarakhand',
  'Other',
]);
const VALID_CATEGORIES = new Set<BucketCategory>([
  'Trek',
  'Destination',
  'Hiking Route',
  'Weekend Camp',
]);
const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['Easy', 'Moderate', 'Challenging']);
const VALID_STATUSES = new Set<BucketStatus>(['saved', 'planned', 'completed']);
const VALID_TEMPLATES = new Set<ChecklistTemplateKey>(['standard', 'winter', 'weekend']);

function clampStr(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function sanitizeImage(value: string | undefined | null, maxLen: number, fallback = ''): string {
  const s = (value ?? '').trim();
  if (!s) return fallback;
  if (
    s.length <= maxLen &&
    (s.startsWith('/assets/') ||
      s.startsWith('https://') ||
      s.startsWith('data:image/jpeg;base64,') ||
      s.startsWith('data:image/png;base64,') ||
      s.startsWith('data:image/webp;base64,'))
  ) {
    return s;
  }
  return fallback;
}

function sanitizeChecklistItems(items: ChecklistItem[]): Array<{
  id: number;
  name: string;
  category: Exclude<ChecklistItem['category'], never>;
  packed: boolean;
  quantity: number;
  notes: string;
  custom: boolean;
}> {
  return normalizeChecklistItems(items)
    .slice(0, 150)
    .map((item, idx) => ({
      id: Number.isInteger(item.id) ? item.id : Date.now() + idx,
      name: clampStr(item.name, 120) || 'Gear item',
      category: item.category,
      packed: Boolean(item.packed),
      quantity: Math.max(1, Math.min(99, Math.round(item.quantity ?? 1))),
      notes: clampStr(item.notes, 120),
      custom: Boolean(item.custom),
    }));
}

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return 0;
}

function timestampToShortDate(value: unknown): string {
  const ms = timestampToMs(value);
  const d = ms > 0 ? new Date(ms) : new Date();
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const inFlightProfileEnsures = new Map<
  string,
  Promise<{ profile: CloudUserProfile; isBrandNew: boolean }>
>();

export function ensureCloudUserProfileWithMeta(
  firebaseUser: FirebaseUser,
): Promise<{ profile: CloudUserProfile; isBrandNew: boolean }> {
  const existingPromise = inFlightProfileEnsures.get(firebaseUser.uid);
  if (existingPromise) return existingPromise;

  const task = ensureCloudUserProfileInternal(firebaseUser).finally(() => {
    inFlightProfileEnsures.delete(firebaseUser.uid);
  });
  inFlightProfileEnsures.set(firebaseUser.uid, task);
  return task;
}

export async function ensureCloudUserProfile(
  firebaseUser: FirebaseUser,
): Promise<CloudUserProfile> {
  const res = await ensureCloudUserProfileWithMeta(firebaseUser);
  return res.profile;
}

async function ensureCloudUserProfileInternal(
  firebaseUser: FirebaseUser,
): Promise<{ profile: CloudUserProfile; isBrandNew: boolean }> {
  const uid = firebaseUser.uid;
  const publicPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const publicRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  try {
    const publicSnap = await getDoc(publicRef);
    const privateSnap = publicSnap.exists() ? await getDoc(privateRef) : null;

    if (publicSnap.exists()) {
      const pub = publicSnap.data();
      const priv = privateSnap?.exists() ? privateSnap.data() : {};
      return {
        isBrandNew: false,
        profile: {
          id: uid,
          email: typeof priv.email === 'string' ? priv.email : (firebaseUser.email ?? ''),
          displayName: String(pub.displayName ?? firebaseUser.displayName ?? 'Explorer'),
          handle: String(pub.handle ?? normalizeHandle('', firebaseUser.displayName ?? 'explorer')),
          avatar: typeof pub.avatarUrl === 'string' && pub.avatarUrl ? pub.avatarUrl : undefined,
          tagline: String(pub.tagline ?? ''),
          city: typeof priv.city === 'string' ? priv.city : String(pub.city ?? ''),
          state: typeof priv.state === 'string' ? priv.state : String(pub.state ?? ''),
          country: typeof priv.country === 'string' ? priv.country : String(pub.country ?? ''),
          privacy: {
            showProfilePublicly: Boolean(pub.showProfilePublicly ?? true),
            showLocation: Boolean(pub.showLocation ?? true),
          },
          joinedAt: String(pub.joinedAt ?? 'Recent'),
          completedCount: Number(pub.completedCount ?? 0),
          savedCount: Number(pub.savedCount ?? 0),
          checklistCount: Number(pub.checklistCount ?? 0),
        },
      };
    }

    const displayName = clampStr(firebaseUser.displayName || 'Explorer', 60) || 'Explorer';
    const suffix = uid.slice(0, 4).toLowerCase().replace(/[^a-z0-9]/g, '');
    const handle = clampStr(normalizeHandle('', `${displayName}_${suffix}`), 40);
    const avatarUrl = sanitizeImage(firebaseUser.photoURL, 80000, '');
    const email = clampStr(firebaseUser.email, 160);
    const joinedAt = new Date().toLocaleDateString('en-IN', {
      month: 'short',
      year: 'numeric',
    });

    const batch = writeBatch(db);
    batch.set(publicRef, {
      ownerId: uid,
      displayName,
      handle,
      avatarUrl,
      tagline: '',
      city: '',
      state: '',
      country: '',
      showProfilePublicly: true,
      showLocation: true,
      joinedAt,
      completedCount: 0,
      savedCount: 0,
      checklistCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(privateRef, {
      ownerId: uid,
      email,
      city: '',
      state: '',
      country: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      isBrandNew: true,
      profile: {
        id: uid,
        email,
        displayName,
        handle,
        avatar: avatarUrl || undefined,
        tagline: '',
        city: '',
        state: '',
        country: '',
        privacy: { showProfilePublicly: true, showLocation: true },
        joinedAt,
        completedCount: 0,
        savedCount: 0,
        checklistCount: 0,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${publicPath} | ${privatePath}`);
  }
}

export async function fetchPublicUserProfile(userId: string): Promise<CloudUserProfile | null> {
  const path = `users/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (!snap.exists()) return null;
    const pub = snap.data();
    return {
      id: userId,
      email: '',
      displayName: String(pub.displayName ?? 'Explorer'),
      handle: String(pub.handle ?? '@explorer'),
      avatar: typeof pub.avatarUrl === 'string' && pub.avatarUrl ? pub.avatarUrl : undefined,
      tagline: String(pub.tagline ?? ''),
      city: pub.showLocation ? String(pub.city ?? '') : '',
      state: pub.showLocation ? String(pub.state ?? '') : '',
      country: pub.showLocation ? String(pub.country ?? '') : '',
      privacy: {
        showProfilePublicly: Boolean(pub.showProfilePublicly),
        showLocation: Boolean(pub.showLocation),
      },
      joinedAt: String(pub.joinedAt ?? ''),
      completedCount: Number(pub.completedCount ?? 0),
      savedCount: Number(pub.savedCount ?? 0),
      checklistCount: Number(pub.checklistCount ?? 0),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudUserProfile(
  uid: string,
  email: string,
  updates: {
    displayName: string;
    handle: string;
    tagline: string;
    city: string;
    state: string;
    country: string;
    avatar?: string;
    showProfilePublicly: boolean;
    showLocation: boolean;
  },
): Promise<{
  displayName: string;
  handle: string;
  avatar?: string;
  tagline: string;
  city: string;
  state: string;
  country: string;
}> {
  const displayName = clampStr(updates.displayName, 60) || 'Explorer';
  const handle = clampStr(normalizeHandle(updates.handle, displayName), 40);
  const tagline = clampStr(updates.tagline, 180);
  const city = clampStr(updates.city, 50);
  const state = clampStr(updates.state, 50);
  const country = clampStr(updates.country, 50);
  const avatarUrl = sanitizeImage(updates.avatar, 80000, '');

  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName,
      handle,
      avatarUrl,
      tagline,
      city: updates.showLocation ? city : '',
      state: updates.showLocation ? state : '',
      country: updates.showLocation ? country : '',
      showProfilePublicly: Boolean(updates.showProfilePublicly),
      showLocation: Boolean(updates.showLocation),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'private', 'info'), {
      email: clampStr(email, 160),
      city,
      state,
      country,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    void updateDoc(doc(db, 'userAccounts', uid), {
      displayName,
      handle,
      avatarUrl,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return {
      displayName,
      handle,
      avatar: avatarUrl || undefined,
      tagline,
      city,
      state,
      country,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncProfileSummaryCounts(
  uid: string,
  counts: { completedCount: number; savedCount: number; checklistCount: number },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      completedCount: Math.max(0, Math.min(9999, counts.completedCount)),
      savedCount: Math.max(0, Math.min(9999, counts.savedCount)),
      checklistCount: Math.max(0, Math.min(9999, counts.checklistCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAuthorMetaOnPosts(
  uid: string,
  postIds: string[],
  meta: { authorName: string; handle: string; authorAvatar?: string },
): Promise<void> {
  if (postIds.length === 0) return;
  const path = `posts (author sync for ${uid})`;
  try {
    const batch = writeBatch(db);
    const avatar = sanitizeImage(meta.authorAvatar, 80000, '');
    for (const id of postIds.slice(0, 40)) {
      batch.update(doc(db, 'posts', id), {
        authorName: clampStr(meta.authorName, 60) || 'Explorer',
        handle: clampStr(meta.handle, 40),
        authorAvatar: avatar,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// Bucket List CRUD
// ---------------------------------------------------------
export async function fetchUserBucketList(uid: string): Promise<BucketListItem[]> {
  const path = `users/${uid}/bucketList`;
  try {
    const q = query(collection(db, 'users', uid, 'bucketList'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      const rawDestId = String(data.destId ?? '');
      const destId = Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, rawDestId)
        ? (rawDestId as DestinationId)
        : undefined;
      return {
        sortOrder: Number(data.sortOrder ?? 0),
        item: {
          id: d.id,
          destId,
          name: String(data.name ?? ''),
          location: String(data.location ?? ''),
          category: VALID_CATEGORIES.has(data.category as BucketCategory)
            ? (data.category as BucketCategory)
            : 'Trek',
          difficulty: VALID_DIFFICULTIES.has(data.difficulty as DifficultyLevel)
            ? (data.difficulty as DifficultyLevel)
            : 'Moderate',
          status: VALID_STATUSES.has(data.status as BucketStatus)
            ? (data.status as BucketStatus)
            : 'saved',
          targetDate: String(data.targetDate ?? ''),
          notes: String(data.notes ?? ''),
          image: typeof data.image === 'string' && data.image ? data.image : undefined,
          createdAt: new Date(timestampToMs(data.createdAt) || Date.now()).toISOString(),
        } satisfies BucketListItem,
      };
    });
    items.sort((a, b) => a.sortOrder - b.sortOrder);
    return items.map((x) => x.item);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudBucketItem(
  uid: string,
  item: BucketListItem,
  sortOrder: number,
): Promise<void> {
  const path = `users/${uid}/bucketList/${item.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'bucketList', item.id), {
      ownerId: uid,
      destId: clampStr(item.destId, 40),
      name: clampStr(item.name, 100) || 'Saved Trail',
      location: clampStr(item.location, 100),
      category: VALID_CATEGORIES.has(item.category) ? item.category : 'Trek',
      difficulty: VALID_DIFFICULTIES.has(item.difficulty) ? item.difficulty : 'Moderate',
      status: VALID_STATUSES.has(item.status) ? item.status : 'saved',
      targetDate: clampStr(item.targetDate, 40),
      notes: clampStr(item.notes, 250),
      image: sanitizeImage(item.image, 250000, ''),
      sortOrder: Math.max(0, Math.min(100000, Math.round(sortOrder))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudBucketItem(
  uid: string,
  itemId: string,
  updates: Partial<Pick<BucketListItem, 'status' | 'targetDate' | 'notes' | 'name' | 'location'>>,
): Promise<void> {
  const path = `users/${uid}/bucketList/${itemId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status && VALID_STATUSES.has(updates.status)) payload.status = updates.status;
  if (typeof updates.targetDate === 'string') payload.targetDate = clampStr(updates.targetDate, 40);
  if (typeof updates.notes === 'string') payload.notes = clampStr(updates.notes, 250);
  if (typeof updates.name === 'string') payload.name = clampStr(updates.name, 100) || 'Saved Trail';
  if (typeof updates.location === 'string') payload.location = clampStr(updates.location, 100);
  try {
    await updateDoc(doc(db, 'users', uid, 'bucketList', itemId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderCloudBucketItems(
  uid: string,
  orderedIds: string[],
): Promise<void> {
  const path = `users/${uid}/bucketList (reorder)`;
  try {
    const batch = writeBatch(db);
    orderedIds.slice(0, 100).forEach((id, index) => {
      batch.update(doc(db, 'users', uid, 'bucketList', id), {
        sortOrder: index,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudBucketItem(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/bucketList/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bucketList', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Trek Checklists CRUD
// ---------------------------------------------------------
export async function fetchUserChecklists(uid: string): Promise<TrekChecklist[]> {
  const path = `users/${uid}/checklists`;
  try {
    const q = query(collection(db, 'users', uid, 'checklists'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      const starter = createChecklistFromDestination('sandakphu', 'Sandakphu Trek', 'Oct 2026');
      await createCloudChecklist(uid, starter);
      return [starter];
    }
    const list = snap.docs.map((d) => {
      const data = d.data();
      const rawDestId = String(data.destId ?? '');
      const destId = Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, rawDestId)
        ? (rawDestId as DestinationId)
        : undefined;
      return {
        updatedMs: timestampToMs(data.updatedAt),
        checklist: {
          id: d.id,
          title: String(data.title ?? 'Trek Checklist'),
          destId,
          templateKey: VALID_TEMPLATES.has(data.templateKey as ChecklistTemplateKey)
            ? (data.templateKey as ChecklistTemplateKey)
            : 'standard',
          targetDate: String(data.targetDate ?? ''),
          notes: String(data.notes ?? ''),
          items: normalizeChecklistItems(Array.isArray(data.items) ? (data.items as ChecklistItem[]) : []),
          updatedAt: new Date(timestampToMs(data.updatedAt) || Date.now()).toISOString(),
        } satisfies TrekChecklist,
      };
    });
    list.sort((a, b) => b.updatedMs - a.updatedMs);
    return list.map((x) => x.checklist);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudChecklist(uid: string, list: TrekChecklist): Promise<void> {
  const path = `users/${uid}/checklists/${list.id}`;
  const items = sanitizeChecklistItems(list.items);
  const packedCount = items.filter((i) => i.packed).length;
  try {
    await setDoc(doc(db, 'users', uid, 'checklists', list.id), {
      ownerId: uid,
      title: clampStr(list.title, 100) || 'Trek Checklist',
      destId: clampStr(list.destId, 40),
      templateKey: VALID_TEMPLATES.has(list.templateKey) ? list.templateKey : 'standard',
      targetDate: clampStr(list.targetDate, 40),
      notes: clampStr(list.notes, 200),
      items,
      packedCount,
      totalCount: items.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudChecklistMeta(
  uid: string,
  checklistId: string,
  updates: { title: string; targetDate: string; notes: string },
): Promise<void> {
  const path = `users/${uid}/checklists/${checklistId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'checklists', checklistId), {
      title: clampStr(updates.title, 100) || 'Trek Checklist',
      targetDate: clampStr(updates.targetDate, 40),
      notes: clampStr(updates.notes, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudChecklistItems(
  uid: string,
  checklistId: string,
  itemsInput: ChecklistItem[],
  templateKey: ChecklistTemplateKey,
): Promise<void> {
  const path = `users/${uid}/checklists/${checklistId}`;
  const items = sanitizeChecklistItems(itemsInput);
  const packedCount = items.filter((i) => i.packed).length;
  try {
    await updateDoc(doc(db, 'users', uid, 'checklists', checklistId), {
      items,
      packedCount,
      totalCount: items.length,
      templateKey: VALID_TEMPLATES.has(templateKey) ? templateKey : 'standard',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudChecklist(uid: string, checklistId: string): Promise<void> {
  const path = `users/${uid}/checklists/${checklistId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'checklists', checklistId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------
// Community Posts, Likes & Comments
// ---------------------------------------------------------
export async function fetchCommunityPosts(currentUid: string | null): Promise<CloudPost[]> {
  const path = 'posts';
  try {
    const q = query(collection(db, 'posts'), where('visibility', '==', 'public'), limit(50));
    const snap = await getDocs(q);
    const posts: CloudPost[] = snap.docs.map((d) => {
      const data = d.data();
      const rawDestId = String(data.destId ?? 'sandakphu');
      const destId = Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, rawDestId)
        ? (rawDestId as DestinationId)
        : 'sandakphu';
      const rawState = String(data.state ?? 'Other');
      return {
        id: d.id,
        isCloud: true,
        authorId: String(data.authorId ?? ''),
        authorName: String(data.authorName ?? 'Explorer'),
        handle: String(data.handle ?? '@explorer'),
        authorAvatar:
          typeof data.authorAvatar === 'string' && data.authorAvatar
            ? data.authorAvatar
            : undefined,
        title: typeof data.title === 'string' && data.title ? data.title : undefined,
        destId,
        dest: String(data.dest ?? 'Himalayan Trail'),
        state: (VALID_STATES.has(rawState) ? rawState : 'Other') as CommunityStory['state'],
        date: String(data.date ?? ''),
        spend: String(data.spend ?? '0'),
        rating: String(data.rating ?? '5.0'),
        image: sanitizeImage(
          String(data.image ?? ''),
          250000,
          DESTINATIONS_BY_ID[destId]?.image ?? INITIAL_STORIES[0].image,
        ),
        quote: String(data.quote ?? ''),
        likesCount: Number(data.likesCount ?? 0),
        commentsCount: Number(data.commentsCount ?? 0),
        likedByMe: false,
        likes: [],
        comments: [],
        commentsLoaded: false,
        createdAtMs: timestampToMs(data.createdAt),
      };
    });

    posts.sort((a, b) => b.createdAtMs - a.createdAtMs);

    if (currentUid && posts.length > 0) {
      const checks = await Promise.all(
        posts.slice(0, 30).map(async (p) => {
          try {
            const likeSnap = await getDoc(doc(db, 'posts', p.id, 'likes', currentUid));
            return likeSnap.exists() ? p.id : null;
          } catch {
            return null;
          }
        }),
      );
      const likedSet = new Set(checks.filter((id): id is string => Boolean(id)));
      return posts.map((p) => ({ ...p, likedByMe: likedSet.has(p.id) }));
    }

    return posts;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudPost(post: CloudPost, authorUid: string): Promise<void> {
  const path = `posts/${post.id}`;
  const fallbackImg = DESTINATIONS_BY_ID[post.destId]?.image ?? INITIAL_STORIES[0].image;
  try {
    await setDoc(doc(db, 'posts', post.id), {
      authorId: authorUid,
      authorName: clampStr(post.authorName, 60) || 'Explorer',
      handle: clampStr(post.handle, 40),
      authorAvatar: sanitizeImage(post.authorAvatar, 80000, ''),
      title: clampStr(post.title, 100),
      destId: clampStr(post.destId, 40) || 'sandakphu',
      dest: clampStr(post.dest, 100) || 'Himalayan Trail',
      state: VALID_STATES.has(post.state) ? post.state : 'Other',
      date: clampStr(post.date, 40) || 'Recent',
      spend: clampStr(post.spend, 20),
      rating: clampStr(post.rating, 10) || '5.0',
      image: sanitizeImage(post.image, 250000, fallbackImg),
      quote: clampStr(post.quote, 1500),
      likesCount: 0,
      commentsCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudPost(
  postId: string,
  updates: Partial<Pick<CommunityStory, 'title' | 'quote' | 'date' | 'spend' | 'rating' | 'image'>>,
): Promise<void> {
  const path = `posts/${postId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) payload.title = clampStr(updates.title, 100);
  if (updates.quote !== undefined) payload.quote = clampStr(updates.quote, 1500);
  if (updates.date !== undefined) payload.date = clampStr(updates.date, 40) || 'Recent';
  if (updates.spend !== undefined) payload.spend = clampStr(updates.spend, 20);
  if (updates.rating !== undefined) payload.rating = clampStr(updates.rating, 10) || '5.0';
  if (updates.image !== undefined) {
    const safe = sanitizeImage(updates.image, 250000, '');
    if (safe) payload.image = safe;
  }
  try {
    await updateDoc(doc(db, 'posts', postId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPost(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleCloudPostLike(
  postId: string,
  uid: string,
  currentlyLiked: boolean,
): Promise<void> {
  const path = `posts/${postId}/likes/${uid}`;
  const likeRef = doc(db, 'posts', postId, 'likes', uid);
  const postRef = doc(db, 'posts', postId);
  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: uid,
        postId,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPostComments(postId: string): Promise<PostComment[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      where('postId', '==', postId),
      limit(100),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        createdMs: timestampToMs(data.createdAt),
        comment: {
          id: d.id,
          authorId: String(data.authorId ?? ''),
          authorName: String(data.authorName ?? 'Explorer'),
          authorHandle: String(data.authorHandle ?? '@explorer'),
          authorAvatar:
            typeof data.authorAvatar === 'string' && data.authorAvatar
              ? data.authorAvatar
              : undefined,
          text: String(data.text ?? ''),
          createdAt: timestampToShortDate(data.createdAt),
        } satisfies PostComment,
      };
    });
    rows.sort((a, b) => a.createdMs - b.createdMs);
    return rows.map((r) => r.comment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCloudPostComment(
  postId: string,
  commentId: string,
  author: UserProfile,
  text: string,
): Promise<void> {
  const path = `posts/${postId}/comments/${commentId}`;
  const commentRef = doc(db, 'posts', postId, 'comments', commentId);
  const postRef = doc(db, 'posts', postId);
  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      postId,
      authorId: author.id,
      authorName: clampStr(author.displayName, 60) || 'Explorer',
      authorHandle: clampStr(author.handle, 40),
      authorAvatar: sanitizeImage(author.avatar, 80000, ''),
      text: clampStr(text, 400),
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudPostComment(postId: string, commentId: string): Promise<void> {
  const path = `posts/${postId}/comments/${commentId}`;
  const commentRef = doc(db, 'posts', postId, 'comments', commentId);
  const postRef = doc(db, 'posts', postId);
  try {
    const batch = writeBatch(db);
    batch.delete(commentRef);
    batch.update(postRef, {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
