import {
  CHECKLIST_TEMPLATES,
  DESTINATIONS_BY_ID,
  IMAGES,
  type ChecklistItem,
  type ChecklistTemplateKey,
  type DestinationId,
  type DifficultyLevel,
} from './trailData';

export type ThemeMode = 'light' | 'dark';
export type AccentPreset = 'forest' | 'cedar' | 'woodland';
export type DashboardTab = 'overview' | 'bucket-list' | 'checklists' | 'my-posts' | 'profile' | 'map-manager' | 'admin-console';
export type BucketStatus = 'saved' | 'planned' | 'completed';
export type BucketCategory = 'Trek' | 'Destination' | 'Hiking Route' | 'Weekend Camp';

export interface BucketListItem {
  id: string;
  destId?: DestinationId;
  name: string;
  location: string;
  category: BucketCategory;
  difficulty: DifficultyLevel;
  status: BucketStatus;
  targetDate: string;
  notes: string;
  image?: string;
  createdAt: string;
}

export interface TrekChecklist {
  id: string;
  title: string;
  destId?: DestinationId;
  templateKey: ChecklistTemplateKey;
  targetDate: string;
  notes: string;
  items: ChecklistItem[];
  updatedAt: string;
}

export interface UserPrivacy {
  showProfilePublicly: boolean;
  showLocation: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  handle: string;
  avatar?: string;
  tagline: string;
  city: string;
  state: string;
  country: string;
  privacy: UserPrivacy;
  joinedAt: string;
}

export interface StoredUserRecord extends UserProfile {
  salt: string;
  passwordHash: string;
}

export interface UserWorkspace {
  bucketList: BucketListItem[];
  checklists: TrekChecklist[];
  activeChecklistId: string;
}

export const THEME_STORAGE_KEY = 'trailrail_theme_v1';
export const ACCENT_STORAGE_KEY = 'trailrail_accent_v1';
const USERS_STORAGE_KEY = 'trailrail_users_v1';
const SESSION_STORAGE_KEY = 'trailrail_session_v1';
const WORKSPACE_PREFIX = 'trailrail_workspace_v1_';

export const DEMO_USER_ID = 'user-demo-alex';

export function formatLocation(profile: Pick<UserProfile, 'city' | 'state' | 'country'>): string {
  return [profile.city, profile.state, profile.country]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function normalizeHandle(raw: string, fallbackName: string): string {
  const base = (raw.trim() || fallbackName.trim() || 'explorer')
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return `@${base || 'explorer'}`;
}

function generateSalt(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback non-cryptographic digest when subtle crypto is unavailable in insecure iframes
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fb-${(hash >>> 0).toString(16)}`;
}

export function toPublicProfile(record: StoredUserRecord): UserProfile {
  const { salt: _salt, passwordHash: _hash, ...profile } = record;
  return profile;
}

export function normalizeChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return items.map((item, idx) => ({
    ...item,
    id: typeof item.id === 'number' ? item.id : Date.now() + idx,
    quantity: typeof item.quantity === 'number' && item.quantity >= 1 ? Math.round(item.quantity) : 1,
    notes: typeof item.notes === 'string' ? item.notes : '',
  }));
}

export function createChecklistFromDestination(
  destId: DestinationId,
  customTitle?: string,
  targetDate = '',
): TrekChecklist {
  const dest = DESTINATIONS_BY_ID[destId];
  const baseTemplate = dest ? dest.recommendedTemplate : 'standard';
  const baseItems = normalizeChecklistItems(
    CHECKLIST_TEMPLATES[baseTemplate].map((item, idx) => ({
      ...item,
      id: Date.now() + idx,
      packed: false,
    })),
  );

  const existingNames = new Set(baseItems.map((i) => i.name.toLowerCase()));
  const destExtras: ChecklistItem[] = (dest?.gear ?? [])
    .filter((label) => !existingNames.has(label.toLowerCase()))
    .map((label, idx) => ({
      id: Date.now() + 500 + idx,
      name: label,
      category: 'Backpacking Gear',
      quantity: 1,
      packed: false,
      notes: `Recommended for ${dest.shortName}`,
      custom: true,
    }));

  return {
    id: `chk-${destId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: customTitle?.trim() || (dest ? dest.name : 'My Himalayan Trek'),
    destId,
    templateKey: baseTemplate,
    targetDate,
    notes: dest ? `${dest.durationLabel} • Max altitude ${dest.altitude}` : '',
    items: [...destExtras, ...baseItems],
    updatedAt: new Date().toISOString(),
  };
}

export function createChecklistFromTemplate(
  title: string,
  templateKey: ChecklistTemplateKey | 'blank',
  targetDate = '',
  notes = '',
): TrekChecklist {
  const resolvedTemplate: ChecklistTemplateKey = templateKey === 'blank' ? 'standard' : templateKey;
  const items =
    templateKey === 'blank'
      ? []
      : normalizeChecklistItems(
          CHECKLIST_TEMPLATES[templateKey].map((item, idx) => ({
            ...item,
            id: Date.now() + idx,
            packed: false,
          })),
        );

  return {
    id: `chk-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || 'Custom Trail Checklist',
    templateKey: resolvedTemplate,
    targetDate: targetDate.trim(),
    notes: notes.trim(),
    items,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultWorkspace(
  legacyItems?: ChecklistItem[],
  legacyTemplate: ChecklistTemplateKey = 'standard',
): UserWorkspace {
  const firstList: TrekChecklist = {
    id: 'chk-sandakphu-starter',
    title: 'Sandakphu Trek',
    destId: 'sandakphu',
    templateKey: legacyTemplate,
    targetDate: 'Oct 2026',
    notes: '6 Days • Max altitude 3,636 m',
    items:
      legacyItems && legacyItems.length > 0
        ? normalizeChecklistItems(legacyItems)
        : normalizeChecklistItems(
            CHECKLIST_TEMPLATES[legacyTemplate].map((item) => ({ ...item })),
          ),
    updatedAt: new Date().toISOString(),
  };

  return {
    bucketList: [],
    checklists: [firstList],
    activeChecklistId: firstList.id,
  };
}

export function createDemoWorkspace(): UserWorkspace {
  const sandakphuList = createChecklistFromDestination('sandakphu', 'Sandakphu Trek', 'Nov 2026');
  sandakphuList.id = 'chk-demo-sandakphu';
  sandakphuList.items = sandakphuList.items.map((item, idx) => ({
    ...item,
    packed: idx < 8,
  }));

  const triundList = createChecklistFromDestination('triund', 'Triund Weekend Hike', 'Apr 2026');
  triundList.id = 'chk-demo-triund';
  triundList.items = triundList.items.map((item) => ({ ...item, packed: true }));

  return {
    bucketList: [
      {
        id: 'bkt-demo-1',
        destId: 'sandakphu',
        name: 'Sandakphu Trek',
        location: 'West Bengal, India',
        category: 'Trek',
        difficulty: 'Moderate',
        status: 'planned',
        targetDate: 'Nov 2026',
        notes: 'Catch the sunrise over Sleeping Buddha from Tumling and Sandakphu ridge.',
        image: IMAGES.sandakphu,
        createdAt: '2026-01-14T10:00:00.000Z',
      },
      {
        id: 'bkt-demo-2',
        destId: 'triund',
        name: 'Triund Ridge Hike',
        location: 'Himachal Pradesh, India',
        category: 'Weekend Camp',
        difficulty: 'Easy',
        status: 'completed',
        targetDate: 'Apr 2025',
        notes: 'Completed my first overnight mountain camp with clear views of Dhauladhar peaks.',
        image: IMAGES.triund,
        createdAt: '2025-03-02T09:00:00.000Z',
      },
      {
        id: 'bkt-demo-3',
        destId: 'valley',
        name: 'Valley of Flowers',
        location: 'Uttarakhand, India',
        category: 'Destination',
        difficulty: 'Easy',
        status: 'saved',
        targetDate: 'Aug 2027',
        notes: 'Pack lightweight rain poncho and waterproof trail shoes for peak bloom.',
        image: IMAGES.valley,
        createdAt: '2026-02-20T12:30:00.000Z',
      },
    ],
    checklists: [sandakphuList, triundList],
    activeChecklistId: sandakphuList.id,
  };
}

export function loadStoredUsers(): StoredUserRecord[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as StoredUserRecord[];
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveStoredUsers(users: StoredUserRecord[]): void {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
}

export function loadSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_STORAGE_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function loadWorkspace(
  ownerKey: string,
  legacyItems?: ChecklistItem[],
  legacyTemplate?: ChecklistTemplateKey,
): UserWorkspace {
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFIX}${ownerKey}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserWorkspace>;
      const checklists =
        Array.isArray(parsed.checklists) && parsed.checklists.length > 0
          ? parsed.checklists.map((list) => ({
              ...list,
              items: normalizeChecklistItems(Array.isArray(list.items) ? list.items : []),
              targetDate: list.targetDate ?? '',
              notes: list.notes ?? '',
            }))
          : createDefaultWorkspace(legacyItems, legacyTemplate).checklists;

      const activeChecklistId = checklists.some((l) => l.id === parsed.activeChecklistId)
        ? (parsed.activeChecklistId as string)
        : checklists[0].id;

      return {
        bucketList: Array.isArray(parsed.bucketList) ? parsed.bucketList : [],
        checklists,
        activeChecklistId,
      };
    }
  } catch {
    // Ignore parse errors
  }
  if (ownerKey === DEMO_USER_ID) {
    return createDemoWorkspace();
  }
  return createDefaultWorkspace(legacyItems, legacyTemplate);
}

export function saveWorkspace(ownerKey: string, workspace: UserWorkspace): void {
  try {
    localStorage.setItem(`${WORKSPACE_PREFIX}${ownerKey}`, JSON.stringify(workspace));
  } catch {
    // Ignore storage quota errors
  }
}

export async function ensureDemoUser(existing: StoredUserRecord[]): Promise<{
  users: StoredUserRecord[];
  demoUser: StoredUserRecord;
}> {
  const found = existing.find((u) => u.id === DEMO_USER_ID);
  if (found) {
    return { users: existing, demoUser: found };
  }
  const salt = generateSalt();
  const passwordHash = await hashPassword('trail123', salt);
  const demoUser: StoredUserRecord = {
    id: DEMO_USER_ID,
    email: 'alex@trailrail.local',
    displayName: 'Alex',
    handle: '@alex_himalayas',
    tagline: 'Mountains are calling, and I must go.',
    city: 'Darjeeling',
    state: 'West Bengal',
    country: 'India',
    privacy: {
      showProfilePublicly: true,
      showLocation: true,
    },
    joinedAt: 'Jan 2025',
    salt,
    passwordHash,
  };
  const nextUsers = [demoUser, ...existing];
  saveStoredUsers(nextUsers);
  // Seed workspace only if none saved yet
  try {
    if (!localStorage.getItem(`${WORKSPACE_PREFIX}${DEMO_USER_ID}`)) {
      saveWorkspace(DEMO_USER_ID, createDemoWorkspace());
    }
  } catch {
    // Ignore storage errors
  }
  return { users: nextUsers, demoUser };
}

export function loadThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore errors
  }
  return 'light';
}

export function loadAccentPreset(): AccentPreset {
  try {
    const saved = localStorage.getItem(ACCENT_STORAGE_KEY);
    if (saved === 'forest' || saved === 'cedar' || saved === 'woodland') return saved;
  } catch {
    // Ignore errors
  }
  return 'forest';
}

export const ACCENT_PRESETS: Array<{
  id: AccentPreset;
  label: string;
  description: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'forest',
    label: 'Forest & Bark',
    description: 'Signature forest green balanced with warm light brown and deep bark.',
    swatches: ['#244B36', '#B68A5C', '#4E3624'],
  },
  {
    id: 'cedar',
    label: 'Pine & Cedar',
    description: 'Deep pine paired with sun-warmed cedar and roasted chestnut accents.',
    swatches: ['#214635', '#C48A53', '#613B20'],
  },
  {
    id: 'woodland',
    label: 'Deep Woodland',
    description: 'Rich evergreen forest tones paired with muted espresso and walnut.',
    swatches: ['#1B3B2B', '#9C7A54', '#3F2C1B'],
  },
];

export { generateSalt };
