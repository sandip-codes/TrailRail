import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { TrekChecklist } from '../data/accountStore';
import type { ChecklistCategory, ChecklistItem } from '../data/trailData';
import { auth, db } from '../firebase';

export interface SharedChecklistSnapshot {
  shareId: string;
  sourceChecklistId: string;
  title: string;
  targetDate: string;
  notes: string;
  sharedAtIso: string;
  packedCount: number;
  totalCount: number;
  completionPct: number;
  items: ChecklistItem[];
  isActive: boolean;
}

const VALID_CATEGORIES = new Set<Exclude<ChecklistCategory, 'All'>>([
  'Clothing',
  'Footwear',
  'Backpacking Gear',
  'Camping Equipment',
  'Food & Hydration',
  'Personal Essentials',
  'First Aid & Safety',
  'Electronics',
]);

function clampStr(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function sanitizeChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return items.slice(0, 150).map((item, idx) => {
    const rawCat = item.category;
    const category: Exclude<ChecklistCategory, 'All'> = VALID_CATEGORIES.has(rawCat)
      ? rawCat
      : 'Clothing';
    const numericId = Number(item.id);
    const id = Number.isInteger(numericId) && numericId > 0 ? numericId : idx + 1;
    return {
      id,
      name: clampStr(item.name, 120) || `Gear Item ${idx + 1}`,
      category,
      packed: Boolean(item.packed),
      quantity: Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1))),
      notes: clampStr(item.notes, 120),
      custom: Boolean(item.custom),
    };
  });
}

function isValidShareId(shareId: string): boolean {
  return /^[a-zA-Z0-9_-]{4,128}$/.test(shareId.trim());
}

export function buildSharedChecklistUrl(shareId: string): string {
  if (typeof window === 'undefined') {
    return `https://trailrail.ai.studio/shared-checklist/${encodeURIComponent(shareId)}`;
  }
  return `${window.location.origin}/shared-checklist/${encodeURIComponent(shareId)}`;
}

export function getWebsiteHomepageUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://trailrail.ai.studio';
  }
  return window.location.origin;
}

export function buildAutomaticShareMessage(
  checklistTitle: string,
  completionPct: number,
  shareUrl: string,
  homeUrl = getWebsiteHomepageUrl(),
): string {
  const safeTitle = checklistTitle.trim() || 'My Trekking Checklist';
  return [
    'Getting ready for my next adventure! \u{1F3D4}\uFE0F',
    '',
    `I've prepared my trekking checklist ("${safeTitle}" \u2014 ${completionPct}% ready) using TrailRail to make sure I don't forget anything important.`,
    '',
    'Check out my checklist and prepare for your own adventure!',
    '',
    shareUrl,
    '',
    'Plan smarter. Explore further.',
    `Discover TrailRail: ${homeUrl}`,
  ].join('\n');
}

async function mintBackendShareId(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to create a shareable checklist link.');
  }
  const token = await user.getIdToken();
  const resp = await fetch('/api/shared-checklists/mint-id', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const payload = (await resp.json().catch(() => ({}))) as {
    shareId?: string;
    error?: string;
  };
  if (!resp.ok || !payload.shareId || !isValidShareId(payload.shareId)) {
    throw new Error(payload.error || 'Could not generate a unique share link right now.');
  }
  return payload.shareId;
}

function docToSnapshot(id: string, data: Record<string, unknown>): SharedChecklistSnapshot {
  const rawItems = Array.isArray(data.items) ? (data.items as ChecklistItem[]) : [];
  const items = sanitizeChecklistItems(rawItems);
  const packedCount =
    typeof data.packedCount === 'number'
      ? data.packedCount
      : items.filter((i) => i.packed).length;
  const totalCount = typeof data.totalCount === 'number' ? data.totalCount : items.length;
  const completionPct =
    typeof data.completionPct === 'number'
      ? data.completionPct
      : totalCount === 0
        ? 0
        : Math.round((packedCount / totalCount) * 100);

  return {
    shareId: id,
    sourceChecklistId: String(data.sourceChecklistId ?? ''),
    title: String(data.title ?? 'Trekking Checklist'),
    targetDate: String(data.targetDate ?? ''),
    notes: String(data.notes ?? ''),
    sharedAtIso: String(data.sharedAtIso ?? new Date().toISOString()),
    packedCount,
    totalCount,
    completionPct,
    items,
    isActive: data.isActive === true,
  };
}

export async function getExistingShareForChecklist(
  ownerId: string,
  sourceChecklistId: string,
): Promise<SharedChecklistSnapshot | null> {
  if (!ownerId || !sourceChecklistId) return null;
  const q = query(
    collection(db, 'sharedChecklists'),
    where('ownerId', '==', ownerId),
    where('sourceChecklistId', '==', sourceChecklistId),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const first = snap.docs[0];
  return docToSnapshot(first.id, first.data() as Record<string, unknown>);
}

export async function publishSharedChecklist(
  ownerId: string,
  checklist: TrekChecklist,
): Promise<SharedChecklistSnapshot> {
  if (!ownerId) {
    throw new Error('Please sign in to publish a shareable checklist link.');
  }
  const existing = await getExistingShareForChecklist(ownerId, checklist.id).catch(() => null);
  if (existing && existing.isActive) {
    return updateSharedChecklistSnapshot(existing.shareId, checklist);
  }

  const shareId = await mintBackendShareId();
  const sanitizedItems = sanitizeChecklistItems(checklist.items);
  const packedCount = sanitizedItems.filter((i) => i.packed).length;
  const totalCount = sanitizedItems.length;
  const completionPct = totalCount === 0 ? 0 : Math.round((packedCount / totalCount) * 100);
  const sharedAtIso = new Date().toISOString();
  const title = clampStr(checklist.title, 100) || 'Trekking Checklist';
  const targetDate = clampStr(checklist.targetDate, 40);
  const notes = clampStr(checklist.notes, 200);
  const sourceChecklistId = clampStr(checklist.id, 128) || 'checklist';

  await setDoc(doc(db, 'sharedChecklists', shareId), {
    ownerId,
    sourceChecklistId,
    title,
    targetDate,
    notes,
    sharedAtIso,
    items: sanitizedItems,
    packedCount,
    totalCount,
    completionPct,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    shareId,
    sourceChecklistId,
    title,
    targetDate,
    notes,
    sharedAtIso,
    packedCount,
    totalCount,
    completionPct,
    items: sanitizedItems,
    isActive: true,
  };
}

export async function updateSharedChecklistSnapshot(
  shareId: string,
  checklist: TrekChecklist,
): Promise<SharedChecklistSnapshot> {
  if (!isValidShareId(shareId)) {
    throw new Error('Invalid share identifier.');
  }
  const sanitizedItems = sanitizeChecklistItems(checklist.items);
  const packedCount = sanitizedItems.filter((i) => i.packed).length;
  const totalCount = sanitizedItems.length;
  const completionPct = totalCount === 0 ? 0 : Math.round((packedCount / totalCount) * 100);
  const sharedAtIso = new Date().toISOString();
  const title = clampStr(checklist.title, 100) || 'Trekking Checklist';
  const targetDate = clampStr(checklist.targetDate, 40);
  const notes = clampStr(checklist.notes, 200);

  await updateDoc(doc(db, 'sharedChecklists', shareId), {
    title,
    targetDate,
    notes,
    sharedAtIso,
    items: sanitizedItems,
    packedCount,
    totalCount,
    completionPct,
    isActive: true,
    updatedAt: serverTimestamp(),
  });

  return {
    shareId,
    sourceChecklistId: checklist.id,
    title,
    targetDate,
    notes,
    sharedAtIso,
    packedCount,
    totalCount,
    completionPct,
    items: sanitizedItems,
    isActive: true,
  };
}

export async function revokeSharedChecklist(shareId: string): Promise<void> {
  if (!isValidShareId(shareId)) return;
  await deleteDoc(doc(db, 'sharedChecklists', shareId));
}

export async function fetchPublicSharedChecklist(
  shareId: string,
): Promise<SharedChecklistSnapshot | null> {
  const cleanId = shareId.trim();
  if (!isValidShareId(cleanId)) return null;
  try {
    const snap = await getDoc(doc(db, 'sharedChecklists', cleanId));
    if (!snap.exists()) return null;
    const parsed = docToSnapshot(snap.id, snap.data() as Record<string, unknown>);
    if (!parsed.isActive) return null;
    return parsed;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission') || msg.includes('Missing or insufficient permissions')) {
      // Missing or revoked documents trigger permission-denied on conditional rules
      return null;
    }
    throw err;
  }
}
