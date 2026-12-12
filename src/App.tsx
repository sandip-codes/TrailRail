import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ACCENT_STORAGE_KEY,
  THEME_STORAGE_KEY,
  createChecklistFromDestination,
  createChecklistFromTemplate,
  ensureDemoUser,
  generateSalt,
  hashPassword,
  loadAccentPreset,
  loadSessionUserId,
  loadStoredUsers,
  loadThemeMode,
  loadWorkspace,
  normalizeChecklistItems,
  normalizeHandle,
  saveSessionUserId,
  saveStoredUsers,
  saveWorkspace,
  toPublicProfile,
  type AccentPreset,
  type BucketListItem,
  type DashboardTab,
  type StoredUserRecord,
  type ThemeMode,
  type TrekChecklist,
  type UserProfile,
  type UserWorkspace,
} from './data/accountStore';
import {
  CHECKLIST_TEMPLATES,
  DESTINATIONS_BY_ID,
  INITIAL_STORIES,
  type ChecklistCategory,
  type ChecklistItem,
  type ChecklistTemplateKey,
  type CommunityStory,
  type DestinationId,
  type GalleryPhoto,
  type PostComment,
  type RouteName,
} from './data/trailData';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PhotoLightbox } from './components/PhotoLightbox';
import { HomePage } from './pages/HomePage';
import { DestinationDetailPage } from './pages/DestinationDetailPage';
import { ChecklistPage } from './pages/ChecklistPage';
import { BudgetPlannerPage } from './pages/BudgetPlannerPage';
import { CommunityStoriesPage } from './pages/CommunityStoriesPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';

const LEGACY_CHECKLIST_STORAGE_KEY = 'trailmate_checklist_v1';
const LEGACY_TEMPLATE_STORAGE_KEY = 'trailmate_template_v1';
const STORIES_STORAGE_KEY = 'trailmate_stories_v1';
const GUEST_WORKSPACE_KEY = 'guest';

interface ParsedHash {
  route: RouteName;
  destId?: DestinationId;
  profileId?: string;
  dashboardTab?: DashboardTab;
  sectionId?: string;
}

function isDestinationId(value: string): value is DestinationId {
  return Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, value);
}

function isDashboardTab(value: string): value is DashboardTab {
  return (
    value === 'overview' ||
    value === 'bucket-list' ||
    value === 'checklists' ||
    value === 'my-posts' ||
    value === 'profile'
  );
}

function parseHash(rawHash: string): ParsedHash {
  const cleaned = rawHash.replace(/^#\/?/, '').trim();
  if (!cleaned) return { route: 'home' };

  const [pathPart, sectionPart] = cleaned.split(':');
  const segments = pathPart.split('/').filter(Boolean);
  const head = segments[0];

  if (head === 'destination') {
    const candidate = segments[1];
    return {
      route: 'destination',
      destId: candidate && isDestinationId(candidate) ? candidate : 'sandakphu',
      sectionId: sectionPart,
    };
  }
  if (head === 'dashboard') {
    const tabCandidate = segments[1] ?? sectionPart ?? 'overview';
    return {
      route: 'dashboard',
      dashboardTab: isDashboardTab(tabCandidate) ? tabCandidate : 'overview',
    };
  }
  if (head === 'profile') {
    return {
      route: 'profile',
      profileId: segments[1],
    };
  }
  if (head === 'auth') {
    return { route: 'auth' };
  }
  if (head === 'checklist' || head === 'budget' || head === 'community') {
    return { route: head, sectionId: sectionPart };
  }
  if (
    head === 'explore' ||
    head === 'start-here' ||
    head === 'seasons' ||
    head === 'contact' ||
    head === 'home'
  ) {
    return { route: 'home', sectionId: head };
  }
  return { route: 'home' };
}

function buildHash(
  route: RouteName,
  options?: {
    destId?: DestinationId;
    profileId?: string;
    dashboardTab?: DashboardTab;
    sectionId?: string;
  },
): string {
  let base = '#/';
  if (route === 'destination') {
    base = `#/destination/${options?.destId ?? 'sandakphu'}`;
  } else if (route === 'dashboard') {
    base =
      options?.dashboardTab && options.dashboardTab !== 'overview'
        ? `#/dashboard/${options.dashboardTab}`
        : '#/dashboard';
  } else if (route === 'profile') {
    base = options?.profileId ? `#/profile/${options.profileId}` : '#/profile';
  } else if (route !== 'home') {
    base = `#/${route}`;
  }
  return options?.sectionId ? `${base}:${options.sectionId}` : base;
}

function loadLegacyTemplate(): ChecklistTemplateKey {
  try {
    const saved = localStorage.getItem(LEGACY_TEMPLATE_STORAGE_KEY);
    if (saved === 'standard' || saved === 'winter' || saved === 'weekend') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'standard';
}

function loadLegacyChecklistItems(): ChecklistItem[] | undefined {
  try {
    const saved = localStorage.getItem(LEGACY_CHECKLIST_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as ChecklistItem[];
      }
    }
  } catch {
    // Ignore parse errors
  }
  return undefined;
}

function loadStories(): CommunityStory[] {
  try {
    const saved = localStorage.getItem(STORIES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return (parsed as CommunityStory[]).map((story) => {
          const fixedImage =
            typeof story.image === 'string' && story.image.includes('lh3.googleusercontent.com')
              ? (DESTINATIONS_BY_ID[story.destId]?.image ?? INITIAL_STORIES[0].image)
              : story.image;
          return {
            ...story,
            image: fixedImage,
            likes: Array.isArray(story.likes) ? story.likes : [],
            comments: Array.isArray(story.comments) ? story.comments : [],
          };
        });
      }
    }
  } catch {
    // Ignore parse errors
  }
  return INITIAL_STORIES.map((story) => ({ ...story, likes: [], comments: [] }));
}

function formatShortDate(date = new Date()): string {
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function App() {
  const initial = parseHash(window.location.hash);

  // Theme & accent customisation
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [accentPreset, setAccentPreset] = useState<AccentPreset>(() => loadAccentPreset());

  // Local accounts & session
  const [users, setUsers] = useState<StoredUserRecord[]>(() => loadStoredUsers());
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => loadSessionUserId());
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const currentUser = useMemo<UserProfile | null>(() => {
    if (!sessionUserId) return null;
    const found = users.find((u) => u.id === sessionUserId);
    return found ? toPublicProfile(found) : null;
  }, [users, sessionUserId]);

  const usersById = useMemo<Record<string, UserProfile>>(() => {
    const map: Record<string, UserProfile> = {};
    for (const u of users) {
      map[u.id] = toPublicProfile(u);
    }
    return map;
  }, [users]);

  const workspaceOwnerKey = currentUser?.id ?? GUEST_WORKSPACE_KEY;

  const [scopedWorkspace, setScopedWorkspace] = useState<{
    ownerKey: string;
    data: UserWorkspace;
  }>(() => ({
    ownerKey: workspaceOwnerKey,
    data: loadWorkspace(workspaceOwnerKey, loadLegacyChecklistItems(), loadLegacyTemplate()),
  }));

  const workspace =
    scopedWorkspace.ownerKey === workspaceOwnerKey
      ? scopedWorkspace.data
      : loadWorkspace(
          workspaceOwnerKey,
          workspaceOwnerKey === GUEST_WORKSPACE_KEY ? loadLegacyChecklistItems() : undefined,
          loadLegacyTemplate(),
        );

  const setWorkspace = useCallback(
    (updater: UserWorkspace | ((prev: UserWorkspace) => UserWorkspace)) => {
      setScopedWorkspace((prev) => {
        const base =
          prev.ownerKey === workspaceOwnerKey
            ? prev.data
            : loadWorkspace(
                workspaceOwnerKey,
                workspaceOwnerKey === GUEST_WORKSPACE_KEY ? loadLegacyChecklistItems() : undefined,
                loadLegacyTemplate(),
              );
        const nextData = typeof updater === 'function' ? updater(base) : updater;
        saveWorkspace(workspaceOwnerKey, nextData);
        return { ownerKey: workspaceOwnerKey, data: nextData };
      });
    },
    [workspaceOwnerKey],
  );

  // Synchronize React state when switching accounts without overwriting storage
  useEffect(() => {
    setScopedWorkspace((prev) => {
      if (prev.ownerKey === workspaceOwnerKey) return prev;
      return {
        ownerKey: workspaceOwnerKey,
        data: loadWorkspace(
          workspaceOwnerKey,
          workspaceOwnerKey === GUEST_WORKSPACE_KEY ? loadLegacyChecklistItems() : undefined,
          loadLegacyTemplate(),
        ),
      };
    });
  }, [workspaceOwnerKey]);

  // Apply and persist Light / Dark theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage errors
    }
  }, [themeMode]);

  // Apply and persist earthy accent preset
  useEffect(() => {
    if (accentPreset === 'forest') {
      document.documentElement.removeAttribute('data-accent');
    } else {
      document.documentElement.setAttribute('data-accent', accentPreset);
    }
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, accentPreset);
    } catch {
      // Ignore storage errors
    }
  }, [accentPreset]);

  // Routing state
  const [route, setRoute] = useState<RouteName>(initial.route);
  const [selectedDestId, setSelectedDestId] = useState<DestinationId>(
    initial.destId ?? 'sandakphu',
  );
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(
    initial.dashboardTab ?? 'overview',
  );
  const [viewedProfileId, setViewedProfileId] = useState<string | undefined>(initial.profileId);
  const [budgetPresetDest, setBudgetPresetDest] = useState<{
    id: DestinationId;
    days?: number;
  }>({ id: 'triund', days: 3 });

  const [stories, setStories] = useState<CommunityStory[]>(() => loadStories());
  const [lightboxPhoto, setLightboxPhoto] = useState<GalleryPhoto | null>(null);

  // Persist community stories
  useEffect(() => {
    try {
      localStorage.setItem(STORIES_STORAGE_KEY, JSON.stringify(stories));
    } catch {
      // Ignore storage quota errors
    }
  }, [stories]);

  const activeChecklist: TrekChecklist = useMemo(() => {
    return (
      workspace.checklists.find((l) => l.id === workspace.activeChecklistId) ??
      workspace.checklists[0]
    );
  }, [workspace]);

  const savedDestIds = useMemo<Set<DestinationId>>(() => {
    const set = new Set<DestinationId>();
    if (!currentUser) return set;
    for (const item of workspace.bucketList) {
      if (item.destId) set.add(item.destId);
    }
    return set;
  }, [workspace.bucketList, currentUser]);

  // Keep document title synchronized with current screen
  useEffect(() => {
    if (route === 'home') {
      document.title = 'TrailRail — Your First Adventure Starts Here';
    } else if (route === 'destination') {
      const trail = DESTINATIONS_BY_ID[selectedDestId];
      document.title = `TrailRail — ${trail ? trail.name : 'Destination Detail'}`;
    } else if (route === 'checklist') {
      document.title = `TrailRail — ${activeChecklist.title} Checklist`;
    } else if (route === 'budget') {
      document.title = 'TrailRail — Budget Planner Tool';
    } else if (route === 'dashboard') {
      document.title = 'TrailRail — Personal Dashboard';
    } else if (route === 'profile') {
      const target = viewedProfileId ? usersById[viewedProfileId] : currentUser;
      document.title = `TrailRail — ${target ? target.displayName : 'Explorer Profile'}`;
    } else if (route === 'auth') {
      document.title = 'TrailRail — Log In & Sign Up';
    } else {
      document.title = 'TrailRail — Community Stories';
    }
  }, [route, selectedDestId, activeChecklist.title, viewedProfileId, usersById, currentUser]);

  const scrollAfterRender = useCallback((sectionId?: string) => {
    window.requestAnimationFrame(() => {
      if (sectionId) {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);

  const pushRoute = useCallback(
    (
      nextRoute: RouteName,
      options?: {
        destId?: DestinationId;
        profileId?: string;
        dashboardTab?: DashboardTab;
        sectionId?: string;
      },
    ) => {
      const nextHash = buildHash(nextRoute, options);
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      setRoute(nextRoute);
      scrollAfterRender(options?.sectionId);
    },
    [scrollAfterRender],
  );

  // Sync browser back/forward navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash(window.location.hash);
      setRoute(parsed.route);
      if (parsed.destId) setSelectedDestId(parsed.destId);
      if (parsed.dashboardTab) setDashboardTab(parsed.dashboardTab);
      setViewedProfileId(parsed.profileId);
      scrollAfterRender(parsed.sectionId);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, [scrollAfterRender]);

  const navigate = useCallback(
    (nextRoute: RouteName, sectionId?: string) => {
      if (nextRoute === 'dashboard' && !currentUser) {
        setAuthMode('login');
        setAuthNotice('Log in or create an account to open your personal dashboard.');
        pushRoute('auth');
        return;
      }
      setAuthNotice(null);
      if (nextRoute === 'destination') {
        pushRoute('destination', { destId: selectedDestId, sectionId });
      } else if (nextRoute === 'dashboard') {
        pushRoute('dashboard', { dashboardTab });
      } else if (nextRoute === 'profile') {
        setViewedProfileId(undefined);
        pushRoute('profile');
      } else {
        pushRoute(nextRoute, { sectionId });
      }
    },
    [currentUser, selectedDestId, dashboardTab, pushRoute],
  );

  const handleOpenAuth = useCallback(
    (mode: 'login' | 'signup', notice: string | null = null) => {
      setAuthMode(mode);
      setAuthNotice(notice);
      pushRoute('auth');
    },
    [pushRoute],
  );

  const handleRequireAuth = useCallback(
    (message: string) => {
      handleOpenAuth('login', message);
    },
    [handleOpenAuth],
  );

  const handleOpenDashboard = useCallback(
    (tab: DashboardTab = 'overview') => {
      if (!currentUser) {
        handleOpenAuth('login', 'Log in or create an account to access your dashboard.');
        return;
      }
      setDashboardTab(tab);
      pushRoute('dashboard', { dashboardTab: tab });
    },
    [currentUser, handleOpenAuth, pushRoute],
  );

  const handleOpenOwnProfile = useCallback(() => {
    if (!currentUser) {
      handleOpenAuth('login', 'Log in to customize and preview your profile.');
      return;
    }
    setViewedProfileId(undefined);
    pushRoute('profile');
  }, [currentUser, handleOpenAuth, pushRoute]);

  const handleViewProfile = useCallback(
    (userId: string) => {
      if (currentUser && userId === currentUser.id) {
        setViewedProfileId(undefined);
        pushRoute('profile');
      } else {
        setViewedProfileId(userId);
        pushRoute('profile', { profileId: userId });
      }
    },
    [currentUser, pushRoute],
  );

  const handleSelectDestination = useCallback(
    (id: DestinationId) => {
      setSelectedDestId(id);
      pushRoute('destination', { destId: id });
    },
    [pushRoute],
  );

  const handleOpenBudgetWithDest = useCallback(
    (id: DestinationId, days?: number) => {
      setBudgetPresetDest({ id, days });
      pushRoute('budget');
    },
    [pushRoute],
  );

  // Auth handlers
  const handleLogin = useCallback(
    async (identifier: string, password: string): Promise<string | null> => {
      const cleaned = identifier.trim().toLowerCase();
      const normalized = cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
      const match = users.find(
        (u) => u.email.toLowerCase() === cleaned || u.handle.toLowerCase() === normalized,
      );
      if (!match) {
        return 'No account found matching that email or @handle in this browser.';
      }
      const attemptHash = await hashPassword(password, match.salt);
      if (attemptHash !== match.passwordHash) {
        return 'Incorrect password. Please try again.';
      }
      setSessionUserId(match.id);
      saveSessionUserId(match.id);
      setAuthNotice(null);
      setDashboardTab('overview');
      pushRoute('dashboard', { dashboardTab: 'overview' });
      return null;
    },
    [users, pushRoute],
  );

  const handleSignUp = useCallback(
    async (payload: {
      displayName: string;
      email: string;
      handle: string;
      password: string;
      tagline: string;
      city: string;
      state: string;
      country: string;
    }): Promise<string | null> => {
      const displayName = payload.displayName.trim();
      const email = payload.email.trim().toLowerCase();
      const handle = normalizeHandle(payload.handle, displayName);
      if (!displayName || !email) {
        return 'Display name and email address are required.';
      }
      if (users.some((u) => u.email.toLowerCase() === email)) {
        return 'An account with this email address already exists.';
      }
      if (users.some((u) => u.handle.toLowerCase() === handle.toLowerCase())) {
        return `The handle ${handle} is already taken. Try a different handle.`;
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(payload.password, salt);
      const joinedAt = new Date().toLocaleDateString('en-IN', {
        month: 'short',
        year: 'numeric',
      });
      const newUser: StoredUserRecord = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        email,
        displayName,
        handle,
        tagline: payload.tagline.trim(),
        city: payload.city.trim(),
        state: payload.state.trim(),
        country: payload.country.trim(),
        privacy: {
          showProfilePublicly: true,
          showLocation: true,
        },
        joinedAt,
        salt,
        passwordHash,
      };

      const nextUsers = [newUser, ...users];
      try {
        saveStoredUsers(nextUsers);
      } catch {
        return 'Browser storage is full. Clear some space and try again.';
      }
      setUsers(nextUsers);
      setSessionUserId(newUser.id);
      saveSessionUserId(newUser.id);
      setAuthNotice(null);
      setDashboardTab('overview');
      pushRoute('dashboard', { dashboardTab: 'overview' });
      return null;
    },
    [users, pushRoute],
  );

  const handleDemoLogin = useCallback(async () => {
    const { users: updatedUsers, demoUser } = await ensureDemoUser(users);
    setUsers(updatedUsers);
    setSessionUserId(demoUser.id);
    saveSessionUserId(demoUser.id);
    setAuthNotice(null);
    setDashboardTab('overview');
    pushRoute('dashboard', { dashboardTab: 'overview' });
  }, [users, pushRoute]);

  const handleLogout = useCallback(() => {
    setSessionUserId(null);
    saveSessionUserId(null);
    if (route === 'dashboard' || (route === 'profile' && !viewedProfileId)) {
      pushRoute('home');
    }
  }, [route, viewedProfileId, pushRoute]);

  // Profile updates
  const handleUpdateProfile = useCallback(
    (updates: {
      displayName: string;
      handle: string;
      tagline: string;
      city: string;
      state: string;
      country: string;
      avatar?: string;
      showProfilePublicly: boolean;
      showLocation: boolean;
    }): string | null => {
      if (!currentUser) return 'You must be logged in to update your profile.';
      const displayName = updates.displayName.trim();
      const handle = normalizeHandle(updates.handle, displayName);
      if (!displayName) return 'Display name cannot be empty.';
      if (
        users.some(
          (u) => u.id !== currentUser.id && u.handle.toLowerCase() === handle.toLowerCase(),
        )
      ) {
        return `The handle ${handle} is already in use.`;
      }

      const nextUsers = users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              displayName,
              handle,
              tagline: updates.tagline.trim(),
              city: updates.city.trim(),
              state: updates.state.trim(),
              country: updates.country.trim(),
              avatar: updates.avatar,
              privacy: {
                showProfilePublicly: updates.showProfilePublicly,
                showLocation: updates.showLocation,
              },
            }
          : u,
      );

      try {
        saveStoredUsers(nextUsers);
      } catch {
        return 'Unable to save profile photo — browser storage limit reached. Try a smaller image.';
      }
      setUsers(nextUsers);

      // Keep author metadata synchronized on the user's posts
      setStories((prev) =>
        prev.map((story) =>
          story.authorId === currentUser.id
            ? { ...story, authorName: displayName, handle, authorAvatar: updates.avatar }
            : story,
        ),
      );
      return null;
    },
    [currentUser, users],
  );

  const handleTogglePrivacy = useCallback(
    (field: 'showProfilePublicly' | 'showLocation', value: boolean) => {
      if (!currentUser) return;
      const nextUsers = users.map((u) =>
        u.id === currentUser.id ? { ...u, privacy: { ...u.privacy, [field]: value } } : u,
      );
      saveStoredUsers(nextUsers);
      setUsers(nextUsers);
    },
    [currentUser, users],
  );

  // Bucket List handlers
  const handleToggleBucketDest = useCallback(
    (destId: DestinationId) => {
      if (!currentUser) {
        handleOpenAuth('login', 'Log in or create an account to save trails to your bucket list.');
        return;
      }
      const dest = DESTINATIONS_BY_ID[destId];
      if (!dest) return;
      setWorkspace((prev) => {
        const exists = prev.bucketList.some((item) => item.destId === destId);
        if (exists) {
          return {
            ...prev,
            bucketList: prev.bucketList.filter((item) => item.destId !== destId),
          };
        }
        const entry: BucketListItem = {
          id: `bkt-${destId}-${Date.now()}`,
          destId,
          name: dest.name,
          location: `${dest.state}, India`,
          category: 'Trek',
          difficulty: dest.difficulty,
          status: 'saved',
          targetDate: dest.seasonLabel,
          notes: '',
          image: dest.image,
          createdAt: new Date().toISOString(),
        };
        return { ...prev, bucketList: [entry, ...prev.bucketList] };
      });
    },
    [currentUser, handleOpenAuth],
  );

  const handleAddBucketItem = useCallback((item: Omit<BucketListItem, 'id' | 'createdAt'>) => {
    const entry: BucketListItem = {
      ...item,
      id: `bkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({ ...prev, bucketList: [entry, ...prev.bucketList] }));
  }, []);

  const handleUpdateBucketItem = useCallback(
    (
      id: string,
      updates: Partial<Pick<BucketListItem, 'status' | 'targetDate' | 'notes' | 'name' | 'location'>>,
    ) => {
      setWorkspace((prev) => ({
        ...prev,
        bucketList: prev.bucketList.map((item) =>
          item.id === id ? { ...item, ...updates } : item,
        ),
      }));
    },
    [],
  );

  const handleRemoveBucketItem = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      bucketList: prev.bucketList.filter((item) => item.id !== id),
    }));
  }, []);

  const handleMoveBucketItem = useCallback((id: string, direction: 'up' | 'down') => {
    setWorkspace((prev) => {
      const idx = prev.bucketList.findIndex((i) => i.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.bucketList.length) return prev;
      const next = [...prev.bucketList];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, bucketList: next };
    });
  }, []);

  // Multi-trek Checklist handlers
  const updateActiveChecklist = useCallback((updater: (list: TrekChecklist) => TrekChecklist) => {
    setWorkspace((prev) => ({
      ...prev,
      checklists: prev.checklists.map((list) =>
        list.id === prev.activeChecklistId
          ? { ...updater(list), updatedAt: new Date().toISOString() }
          : list,
      ),
    }));
  }, []);

  const handleSelectChecklist = useCallback((id: string) => {
    setWorkspace((prev) => ({ ...prev, activeChecklistId: id }));
  }, []);

  const handleOpenChecklistById = useCallback(
    (id: string) => {
      setWorkspace((prev) => ({ ...prev, activeChecklistId: id }));
      pushRoute('checklist');
    },
    [pushRoute],
  );

  const handleCreateDestChecklist = useCallback(
    (destId: DestinationId, customTitle?: string, targetDate = '') => {
      const created = createChecklistFromDestination(destId, customTitle, targetDate);
      setWorkspace((prev) => ({
        ...prev,
        checklists: [created, ...prev.checklists],
        activeChecklistId: created.id,
      }));
    },
    [],
  );

  const handleOpenOrCreateDestChecklist = useCallback(
    (destId: DestinationId, customTitle?: string) => {
      setWorkspace((prev) => {
        const existing = prev.checklists.find((l) => l.destId === destId);
        if (existing) {
          return { ...prev, activeChecklistId: existing.id };
        }
        const created = createChecklistFromDestination(destId, customTitle);
        return {
          ...prev,
          checklists: [created, ...prev.checklists],
          activeChecklistId: created.id,
        };
      });
      pushRoute('checklist');
    },
    [pushRoute],
  );

  const handleOpenOrCreateNamedChecklist = useCallback(
    (title: string, targetDate = '') => {
      setWorkspace((prev) => {
        const existing = prev.checklists.find(
          (l) => l.title.toLowerCase() === title.trim().toLowerCase(),
        );
        if (existing) {
          return { ...prev, activeChecklistId: existing.id };
        }
        const created = createChecklistFromTemplate(title, 'standard', targetDate);
        return {
          ...prev,
          checklists: [created, ...prev.checklists],
          activeChecklistId: created.id,
        };
      });
      pushRoute('checklist');
    },
    [pushRoute],
  );

  const handleCreateCustomChecklist = useCallback(
    (
      title: string,
      template: ChecklistTemplateKey | 'blank',
      targetDate: string,
      notes: string,
      shouldNavigate = false,
    ) => {
      const created = createChecklistFromTemplate(title, template, targetDate, notes);
      setWorkspace((prev) => ({
        ...prev,
        checklists: [created, ...prev.checklists],
        activeChecklistId: created.id,
      }));
      if (shouldNavigate) pushRoute('checklist');
    },
    [pushRoute],
  );

  const handleUpdateChecklistMeta = useCallback(
    (id: string, updates: Partial<Pick<TrekChecklist, 'title' | 'targetDate' | 'notes'>>) => {
      setWorkspace((prev) => ({
        ...prev,
        checklists: prev.checklists.map((list) =>
          list.id === id ? { ...list, ...updates, updatedAt: new Date().toISOString() } : list,
        ),
      }));
    },
    [],
  );

  const handleDuplicateChecklist = useCallback((id: string) => {
    setWorkspace((prev) => {
      const source = prev.checklists.find((l) => l.id === id);
      if (!source) return prev;
      const copy: TrekChecklist = {
        ...source,
        id: `chk-copy-${Date.now()}`,
        title: `${source.title} (Copy)`,
        items: source.items.map((item, idx) => ({ ...item, id: Date.now() + idx })),
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        checklists: [copy, ...prev.checklists],
        activeChecklistId: copy.id,
      };
    });
  }, []);

  const handleDeleteChecklist = useCallback((id: string) => {
    setWorkspace((prev) => {
      if (prev.checklists.length <= 1) return prev;
      const remaining = prev.checklists.filter((l) => l.id !== id);
      const nextActive =
        prev.activeChecklistId === id ? remaining[0].id : prev.activeChecklistId;
      return { ...prev, checklists: remaining, activeChecklistId: nextActive };
    });
  }, []);

  const handleApplyTemplateToActive = useCallback(
    (nextKey: ChecklistTemplateKey) => {
      updateActiveChecklist((list) => ({
        ...list,
        templateKey: nextKey,
        items: normalizeChecklistItems(
          CHECKLIST_TEMPLATES[nextKey].map((item, idx) => ({ ...item, id: Date.now() + idx })),
        ),
      }));
    },
    [updateActiveChecklist],
  );

  const handleToggleChecklistItem = useCallback(
    (id: number) => {
      updateActiveChecklist((list) => ({
        ...list,
        items: list.items.map((item) =>
          item.id === id ? { ...item, packed: !item.packed } : item,
        ),
      }));
    },
    [updateActiveChecklist],
  );

  const handleAddChecklistItem = useCallback(
    (
      name: string,
      category: Exclude<ChecklistCategory, 'All'>,
      quantity: number,
      notes: string,
    ) => {
      updateActiveChecklist((list) => ({
        ...list,
        items: [
          {
            id: Date.now(),
            name,
            category,
            quantity,
            notes,
            packed: false,
            custom: true,
          },
          ...list.items,
        ],
      }));
    },
    [updateActiveChecklist],
  );

  const handleUpdateChecklistItem = useCallback(
    (
      id: number,
      updates: Partial<Pick<ChecklistItem, 'name' | 'category' | 'quantity' | 'notes'>>,
    ) => {
      updateActiveChecklist((list) => ({
        ...list,
        items: list.items.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
    },
    [updateActiveChecklist],
  );

  const handleRemoveChecklistItem = useCallback(
    (id: number) => {
      updateActiveChecklist((list) => ({
        ...list,
        items: list.items.filter((item) => item.id !== id),
      }));
    },
    [updateActiveChecklist],
  );

  const handleSetAllPacked = useCallback(
    (packed: boolean) => {
      updateActiveChecklist((list) => ({
        ...list,
        items: list.items.map((item) => ({ ...item, packed })),
      }));
    },
    [updateActiveChecklist],
  );

  // Community story handlers
  const handleAddStory = useCallback((story: CommunityStory) => {
    setStories((prev) => [story, ...prev]);
  }, []);

  const handleUpdateStory = useCallback(
    (
      storyId: string,
      updates: Partial<
        Pick<CommunityStory, 'title' | 'quote' | 'date' | 'spend' | 'rating' | 'image'>
      >,
    ) => {
      setStories((prev) =>
        prev.map((story) => (story.id === storyId ? { ...story, ...updates } : story)),
      );
    },
    [],
  );

  const handleDeleteStory = useCallback((storyId: string) => {
    setStories((prev) => prev.filter((story) => story.id !== storyId));
  }, []);

  const handleToggleLike = useCallback(
    (storyId: string) => {
      if (!currentUser) return;
      setStories((prev) =>
        prev.map((story) => {
          if (story.id !== storyId) return story;
          const likes = story.likes ?? [];
          const hasLiked = likes.includes(currentUser.id);
          return {
            ...story,
            likes: hasLiked
              ? likes.filter((id) => id !== currentUser.id)
              : [...likes, currentUser.id],
          };
        }),
      );
    },
    [currentUser],
  );

  const handleAddComment = useCallback(
    (storyId: string, text: string) => {
      if (!currentUser) return;
      const comment: PostComment = {
        id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: currentUser.id,
        authorName: currentUser.displayName,
        authorHandle: currentUser.handle,
        authorAvatar: currentUser.avatar,
        text,
        createdAt: formatShortDate(),
      };
      setStories((prev) =>
        prev.map((story) =>
          story.id === storyId
            ? { ...story, comments: [...(story.comments ?? []), comment] }
            : story,
        ),
      );
    },
    [currentUser],
  );

  const handleDeleteComment = useCallback((storyId: string, commentId: string) => {
    setStories((prev) =>
      prev.map((story) =>
        story.id === storyId
          ? { ...story, comments: (story.comments ?? []).filter((c) => c.id !== commentId) }
          : story,
      ),
    );
  }, []);

  const currentUserPosts = useMemo(
    () => (currentUser ? stories.filter((s) => s.authorId === currentUser.id) : []),
    [stories, currentUser],
  );

  const profileTarget: UserProfile | null = viewedProfileId
    ? (usersById[viewedProfileId] ?? null)
    : currentUser;
  const isViewingOwnProfile = Boolean(currentUser && profileTarget?.id === currentUser.id);
  const profilePosts = useMemo(
    () => (profileTarget ? stories.filter((s) => s.authorId === profileTarget.id) : []),
    [stories, profileTarget],
  );
  const profileWorkspace = useMemo(() => {
    if (!profileTarget) return null;
    if (isViewingOwnProfile) return workspace;
    return loadWorkspace(profileTarget.id);
  }, [profileTarget, isViewingOwnProfile, workspace]);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
      <Navbar
        activeRoute={route}
        themeMode={themeMode}
        currentUser={currentUser}
        onToggleTheme={() => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onNavigate={navigate}
        onOpenAuth={(mode) => handleOpenAuth(mode)}
        onOpenDashboard={handleOpenDashboard}
        onOpenOwnProfile={handleOpenOwnProfile}
        onLogout={handleLogout}
      />

      {route === 'home' && (
        <HomePage
          checklistItems={activeChecklist.items}
          onToggleChecklistItem={handleToggleChecklistItem}
          stories={stories}
          onNavigate={navigate}
          onSelectDestination={handleSelectDestination}
          onOpenBudgetWithDest={handleOpenBudgetWithDest}
          onOpenPhoto={setLightboxPhoto}
          savedDestIds={savedDestIds}
          onToggleBucketDest={handleToggleBucketDest}
        />
      )}

      {route === 'destination' && (
        <DestinationDetailPage
          destinationId={selectedDestId}
          isSavedInBucket={savedDestIds.has(selectedDestId)}
          onToggleBucketDest={handleToggleBucketDest}
          onSelectDestination={handleSelectDestination}
          onNavigate={navigate}
          onOpenBudgetWithDest={handleOpenBudgetWithDest}
          onOpenChecklistForDest={(id) => handleOpenOrCreateDestChecklist(id)}
        />
      )}

      {route === 'checklist' && (
        <ChecklistPage
          currentUser={currentUser}
          checklists={workspace.checklists}
          activeChecklist={activeChecklist}
          onSelectChecklist={handleSelectChecklist}
          onCreateDestChecklist={handleCreateDestChecklist}
          onCreateCustomChecklist={(title, template, date, notes) =>
            handleCreateCustomChecklist(title, template, date, notes, false)
          }
          onUpdateChecklistMeta={handleUpdateChecklistMeta}
          onDuplicateChecklist={handleDuplicateChecklist}
          onDeleteChecklist={handleDeleteChecklist}
          onApplyTemplate={handleApplyTemplateToActive}
          onToggleItem={handleToggleChecklistItem}
          onAddItem={handleAddChecklistItem}
          onUpdateItem={handleUpdateChecklistItem}
          onRemoveItem={handleRemoveChecklistItem}
          onSetAllPacked={handleSetAllPacked}
          onNavigate={navigate}
        />
      )}

      {route === 'budget' && (
        <BudgetPlannerPage
          initialDestId={budgetPresetDest.id}
          initialDays={budgetPresetDest.days}
          onNavigate={navigate}
        />
      )}

      {route === 'community' && (
        <CommunityStoriesPage
          currentUser={currentUser}
          usersById={usersById}
          stories={stories}
          onAddStory={handleAddStory}
          onDeleteStory={handleDeleteStory}
          onToggleLike={handleToggleLike}
          onAddComment={handleAddComment}
          onDeleteComment={handleDeleteComment}
          onSelectDestination={handleSelectDestination}
          onViewProfile={handleViewProfile}
          onOpenDashboard={handleOpenDashboard}
          onOpenPhoto={setLightboxPhoto}
          onRequireAuth={handleRequireAuth}
          onNavigate={navigate}
        />
      )}

      {route === 'auth' && (
        <AuthPage
          key={authMode}
          initialMode={authMode}
          notice={authNotice}
          onLogin={handleLogin}
          onSignUp={handleSignUp}
          onDemoLogin={handleDemoLogin}
          onNavigate={navigate}
        />
      )}

      {route === 'dashboard' && currentUser && (
        <DashboardPage
          user={currentUser}
          activeTab={dashboardTab}
          onChangeTab={(tab) => {
            setDashboardTab(tab);
            pushRoute('dashboard', { dashboardTab: tab });
          }}
          bucketList={workspace.bucketList}
          checklists={workspace.checklists}
          userPosts={currentUserPosts}
          themeMode={themeMode}
          accentPreset={accentPreset}
          onChangeTheme={setThemeMode}
          onChangeAccent={setAccentPreset}
          onAddBucketItem={handleAddBucketItem}
          onUpdateBucketItem={handleUpdateBucketItem}
          onRemoveBucketItem={handleRemoveBucketItem}
          onMoveBucketItem={handleMoveBucketItem}
          onOpenChecklist={handleOpenChecklistById}
          onOpenOrCreateDestChecklist={handleOpenOrCreateDestChecklist}
          onOpenOrCreateNamedChecklist={handleOpenOrCreateNamedChecklist}
          onCreateCustomChecklist={(title, template, date, notes) =>
            handleCreateCustomChecklist(title, template, date, notes, true)
          }
          onDeleteChecklist={handleDeleteChecklist}
          onAddStory={handleAddStory}
          onUpdateStory={handleUpdateStory}
          onDeleteStory={handleDeleteStory}
          onTogglePrivacy={handleTogglePrivacy}
          onSelectDestination={handleSelectDestination}
          onOpenPhoto={setLightboxPhoto}
          onOpenOwnProfile={handleOpenOwnProfile}
          onNavigate={navigate}
          onLogout={handleLogout}
        />
      )}

      {route === 'dashboard' && !currentUser && (
        <AuthPage
          initialMode="login"
          notice="Log in or create an account to open your personal dashboard."
          onLogin={handleLogin}
          onSignUp={handleSignUp}
          onDemoLogin={handleDemoLogin}
          onNavigate={navigate}
        />
      )}

      {route === 'profile' && (
        <ProfilePage
          profile={profileTarget}
          isOwnProfile={isViewingOwnProfile}
          posts={profilePosts}
          completedCount={
            profileWorkspace?.bucketList.filter((i) => i.status === 'completed').length ?? 0
          }
          savedCount={profileWorkspace?.bucketList.length ?? 0}
          checklistCount={profileWorkspace?.checklists.length ?? 0}
          themeMode={themeMode}
          accentPreset={accentPreset}
          onChangeTheme={setThemeMode}
          onChangeAccent={setAccentPreset}
          onUpdateProfile={handleUpdateProfile}
          onOpenDashboard={handleOpenDashboard}
          onSelectDestination={handleSelectDestination}
          onOpenPhoto={setLightboxPhoto}
          onNavigate={navigate}
        />
      )}

      <Footer onNavigate={navigate} />

      <PhotoLightbox photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
