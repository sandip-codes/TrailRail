import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { auth, googleProvider } from './firebase';
import {
  addCloudPostComment,
  createCloudBucketItem,
  createCloudChecklist,
  createCloudPost,
  deleteCloudBucketItem,
  deleteCloudChecklist,
  deleteCloudPost,
  deleteCloudPostComment,
  ensureCloudUserProfileWithMeta,
  fetchCommunityPosts,
  fetchPostComments,
  fetchPublicUserProfile,
  fetchUserBucketList,
  fetchUserChecklists,
  reorderCloudBucketItems,
  saveCloudUserProfile,
  syncAuthorMetaOnPosts,
  syncProfileSummaryCounts,
  toggleCloudPostLike,
  updateCloudBucketItem,
  updateCloudChecklistItems,
  updateCloudChecklistMeta,
  updateCloudPost,
  type CloudPost,
  type CloudUserProfile,
} from './services/firestoreService';
import { DEFAULT_TRAIL_MAPS, type TrailMapRecord } from './data/trailMapsData';
import { fetchPublishedTrailMaps, isMapAdmin } from './services/trailMapsService';
import {
  initAnalytics,
  trackAuthEvent,
  trackFeatureEvent,
  trackPageView,
} from './services/analyticsService';
import { fetchAdminNotifications, syncUserDirectoryAndNotify } from './services/adminService';
import {
  ACCENT_STORAGE_KEY,
  THEME_STORAGE_KEY,
  createChecklistFromDestination,
  createChecklistFromTemplate,
  createDefaultWorkspace,
  loadAccentPreset,
  loadThemeMode,
  loadWorkspace,
  normalizeChecklistItems,
  saveWorkspace,
  type AccentPreset,
  type BucketListItem,
  type DashboardTab,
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
import { MakuChatbot } from './components/maku/MakuChatbot';
import { OfflineBanner } from './components/pwa/OfflineBanner';
import { ShareChecklistModal } from './components/checklist/ShareChecklistModal';
import { HomePage } from './pages/HomePage';
import { DestinationDetailPage } from './pages/DestinationDetailPage';
import { ChecklistPage } from './pages/ChecklistPage';
import { SharedChecklistPage } from './pages/SharedChecklistPage';
import { BudgetPlannerPage } from './pages/BudgetPlannerPage';
import { CommunityStoriesPage } from './pages/CommunityStoriesPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';

const LEGACY_CHECKLIST_STORAGE_KEY = 'trailmate_checklist_v1';
const LEGACY_TEMPLATE_STORAGE_KEY = 'trailmate_template_v1';
const GUEST_WORKSPACE_KEY = 'guest';

interface ParsedHash {
  route: RouteName;
  destId?: DestinationId;
  profileId?: string;
  shareId?: string;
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
    value === 'profile' ||
    value === 'map-manager' ||
    value === 'admin-console'
  );
}

function parseHash(rawHash: string): ParsedHash {
  const cleaned = rawHash.replace(/^#\/?/, '').trim();
  if (!cleaned) return { route: 'home' };

  const [pathPart, sectionPart] = cleaned.split(':');
  const segments = pathPart.split('/').filter(Boolean);
  const head = segments[0];

  if (head === 'shared-checklist' && segments[1]) {
    return {
      route: 'shared-checklist',
      shareId: decodeURIComponent(segments[1]),
    };
  }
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

function parseLocationRoute(pathname: string, rawHash: string): ParsedHash {
  const cleanPath = pathname.replace(/\/+$/, '');
  if (cleanPath.startsWith('/shared-checklist/')) {
    const rawId = cleanPath.slice('/shared-checklist/'.length).split('/')[0]?.trim();
    if (rawId) {
      return {
        route: 'shared-checklist',
        shareId: decodeURIComponent(rawId),
      };
    }
  }
  return parseHash(rawHash);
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

function formatShortDate(date = new Date()): string {
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatSyncError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Daily cloud database quota has been reached. Quota resets daily at midnight Pacific time.';
  }
  if (raw.includes('Missing or insufficient permissions')) {
    return 'Permission denied while syncing with the cloud. Try signing out and back in with Google.';
  }
  return 'Could not sync your latest change to Firebase. Please check your connection and try again.';
}

export default function App() {
  const initial = parseLocationRoute(window.location.pathname, window.location.hash);

  // Theme & accent customisation (stored locally in browser)
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [accentPreset, setAccentPreset] = useState<AccentPreset>(() => loadAccentPreset());

  // Firebase Auth & cloud user state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<CloudUserProfile | null>(null);
  const [profileCache, setProfileCache] = useState<Record<string, CloudUserProfile | null>>({});
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [adminUnreadCount, setAdminUnreadCount] = useState<number>(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Routing state
  const [route, setRoute] = useState<RouteName>(initial.route);
  const [selectedDestId, setSelectedDestId] = useState<DestinationId>(
    initial.destId ?? 'sandakphu',
  );
  const [selectedCustomRouteId, setSelectedCustomRouteId] = useState<string | null>(null);
  const [cloudTrailMaps, setCloudTrailMaps] = useState<Record<string, TrailMapRecord>>({});
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(
    initial.dashboardTab ?? 'overview',
  );
  const [viewedProfileId, setViewedProfileId] = useState<string | undefined>(initial.profileId);
  const [sharedChecklistId, setSharedChecklistId] = useState<string>(initial.shareId ?? '');
  const [shareModalChecklist, setShareModalChecklist] = useState<TrekChecklist | null>(null);
  const [budgetPresetDest, setBudgetPresetDest] = useState<{
    id: DestinationId;
    days?: number;
  }>({ id: 'triund', days: 3 });

  // Workspace state (guest stored in localStorage; signed-in stored in Firestore)
  const [guestWorkspace, setGuestWorkspace] = useState<UserWorkspace>(() =>
    loadWorkspace(GUEST_WORKSPACE_KEY, loadLegacyChecklistItems(), loadLegacyTemplate()),
  );
  const [cloudWorkspace, setCloudWorkspace] = useState<UserWorkspace>(() =>
    createDefaultWorkspace(),
  );

  // Cloud community posts + illustrative sample showcase stories
  const [cloudPosts, setCloudPosts] = useState<CloudPost[]>([]);
  const [sampleStories, setSampleStories] = useState<CommunityStory[]>(() =>
    INITIAL_STORIES.map((story) => ({
      ...story,
      isCloud: false,
      likes: [],
      comments: [],
      likesCount: 0,
      commentsCount: 0,
      likedByMe: false,
    })),
  );
  const [lightboxPhoto, setLightboxPhoto] = useState<GalleryPhoto | null>(null);

  // Debounce timer for rapid checklist item toggles/quantity changes
  const checklistSyncTimerRef = useRef<number | null>(null);
  const pendingChecklistRef = useRef<{
    uid: string;
    checklistId: string;
    items: ChecklistItem[];
    templateKey: ChecklistTemplateKey;
  } | null>(null);

  const flushChecklistSync = useCallback(() => {
    if (checklistSyncTimerRef.current !== null) {
      window.clearTimeout(checklistSyncTimerRef.current);
      checklistSyncTimerRef.current = null;
    }
    const pending = pendingChecklistRef.current;
    if (!pending) return;
    pendingChecklistRef.current = null;
    void updateCloudChecklistItems(
      pending.uid,
      pending.checklistId,
      pending.items,
      pending.templateKey,
    ).catch((err) => setSyncError(formatSyncError(err)));
  }, []);

  const scheduleChecklistSync = useCallback(
    (uid: string, checklistId: string, items: ChecklistItem[], templateKey: ChecklistTemplateKey) => {
      pendingChecklistRef.current = { uid, checklistId, items, templateKey };
      if (checklistSyncTimerRef.current !== null) {
        window.clearTimeout(checklistSyncTimerRef.current);
      }
      checklistSyncTimerRef.current = window.setTimeout(() => {
        flushChecklistSync();
      }, 650);
    },
    [flushChecklistSync],
  );

  useEffect(() => {
    return () => {
      flushChecklistSync();
    };
  }, [flushChecklistSync]);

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

  // Subscribe to Firebase Auth state
  useEffect(() => {
    void initAnalytics();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCurrentUser(null);
        setPendingVerificationEmail(null);
        setAdminUnreadCount(0);
        setCloudWorkspace(createDefaultWorkspace());
      } else if (!user.emailVerified) {
        setPendingVerificationEmail(user.email ?? 'your email');
        setCurrentUser(null);
      } else {
        setPendingVerificationEmail(null);
      }
    });
    return unsubscribe;
  }, []);

  // Load authenticated user's profile, bucket list, and trek checklists from Firestore (with offline local fallback)
  const uid = firebaseUser?.emailVerified ? firebaseUser.uid : null;
  const [cloudHydratedUid, setCloudHydratedUid] = useState<string | null>(null);
  useEffect(() => {
    if (!authReady || !firebaseUser || !uid || !firebaseUser.emailVerified) {
      setCloudHydratedUid(null);
      return;
    }
    let cancelled = false;

    // Immediately show any locally cached workspace for this account so checklists work offline on reload
    const cachedWorkspace = loadWorkspace(uid);
    setCloudWorkspace(cachedWorkspace);
    setCloudHydratedUid(uid);

    const loadUserData = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        setSyncError(null);
        const { profile, isBrandNew } = await ensureCloudUserProfileWithMeta(firebaseUser);
        if (cancelled) return;
        setCurrentUser(profile);
        setProfileCache((prev) => ({ ...prev, [uid]: profile }));

        void syncUserDirectoryAndNotify(firebaseUser, profile, isBrandNew).catch(() => {});

        const [bucketList, checklists] = await Promise.all([
          fetchUserBucketList(uid),
          fetchUserChecklists(uid),
        ]);
        if (cancelled) return;

        const nextWorkspace: UserWorkspace = {
          bucketList,
          checklists,
          activeChecklistId: checklists[0]?.id ?? '',
        };
        setCloudWorkspace(nextWorkspace);
        saveWorkspace(uid, nextWorkspace);

        // Keep public profile summary counts accurate if they differ
        const completedCount = bucketList.filter((i) => i.status === 'completed').length;
        const savedCount = bucketList.length;
        const checklistCount = checklists.length;
        if (
          profile.completedCount !== completedCount ||
          profile.savedCount !== savedCount ||
          profile.checklistCount !== checklistCount
        ) {
          void syncProfileSummaryCounts(uid, { completedCount, savedCount, checklistCount }).catch(
            () => {},
          );
          setCurrentUser((prev) =>
            prev ? { ...prev, completedCount, savedCount, checklistCount } : prev,
          );
        }
      } catch (err) {
        if (!cancelled && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          const rawMsg = err instanceof Error ? err.message : String(err);
          if (!rawMsg.includes('the client is offline')) {
            setSyncError(formatSyncError(err));
          }
        }
      }
    };

    const handleOnline = () => {
      void loadUserData();
    };
    window.addEventListener('online', handleOnline);
    void loadUserData();
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, [authReady, firebaseUser, uid]);

  // Keep a local offline copy of the signed-in user's checklists and bucket list
  useEffect(() => {
    if (uid && cloudHydratedUid === uid) {
      saveWorkspace(uid, cloudWorkspace);
    }
  }, [uid, cloudHydratedUid, cloudWorkspace]);

  // Load public community posts once auth readiness settles (or when signed-in user changes)
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const loadPosts = () => {
      void fetchCommunityPosts(uid)
        .then((posts) => {
          if (!cancelled) {
            setCloudPosts(posts);
            setSyncError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setSyncError(formatSyncError(err));
        });
    };

    const handleOnline = () => {
      loadPosts();
    };
    window.addEventListener('online', handleOnline);
    loadPosts();
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, [authReady, uid]);

  // Load published cloud trail map overrides & custom destinations
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    void fetchPublishedTrailMaps()
      .then((rows) => {
        if (cancelled) return;
        const mapByDest: Record<string, TrailMapRecord> = {};
        for (const r of rows) {
          mapByDest[r.destinationId] = r;
        }
        setCloudTrailMaps(mapByDest);
      })
      .catch(() => {
        // Fall back silently to DEFAULT_TRAIL_MAPS
      });
    return () => {
      cancelled = true;
    };
  }, [authReady]);

  // Lazy-load viewed other user's public profile
  useEffect(() => {
    if (!authReady || route !== 'profile' || !viewedProfileId) return;
    if (viewedProfileId === currentUser?.id) return;
    if (Object.prototype.hasOwnProperty.call(profileCache, viewedProfileId)) return;

    let cancelled = false;
    void fetchPublicUserProfile(viewedProfileId)
      .then((prof) => {
        if (!cancelled) {
          setProfileCache((prev) => ({ ...prev, [viewedProfileId]: prof }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProfileCache((prev) => ({ ...prev, [viewedProfileId]: null }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, route, viewedProfileId, currentUser?.id, profileCache]);

  const workspace = currentUser ? cloudWorkspace : guestWorkspace;

  const updateGuestWorkspace = useCallback(
    (updater: (prev: UserWorkspace) => UserWorkspace) => {
      setGuestWorkspace((prev) => {
        const next = updater(prev);
        saveWorkspace(GUEST_WORKSPACE_KEY, next);
        return next;
      });
    },
    [],
  );

  const activeChecklist: TrekChecklist = useMemo(() => {
    return (
      workspace.checklists.find((l) => l.id === workspace.activeChecklistId) ??
      workspace.checklists[0] ??
      createDefaultWorkspace().checklists[0]
    );
  }, [workspace]);

  const savedDestIds = useMemo<Set<DestinationId>>(() => {
    const set = new Set<DestinationId>();
    if (!currentUser) return set;
    for (const item of cloudWorkspace.bucketList) {
      if (item.destId) set.add(item.destId);
    }
    return set;
  }, [cloudWorkspace.bucketList, currentUser]);

  const allStories = useMemo<CommunityStory[]>(
    () => [...cloudPosts, ...sampleStories],
    [cloudPosts, sampleStories],
  );

  const usersById = useMemo<Record<string, UserProfile>>(() => {
    const map: Record<string, UserProfile> = {};
    for (const [id, prof] of Object.entries(profileCache)) {
      if (prof) map[id] = prof;
    }
    if (currentUser) map[currentUser.id] = currentUser;
    return map;
  }, [profileCache, currentUser]);

  // Sync summary counters on user's public profile doc
  const pushSummaryCounts = useCallback(
    (nextBucket: BucketListItem[], nextChecklists: TrekChecklist[]) => {
      if (!currentUser) return;
      const counts = {
        completedCount: nextBucket.filter((i) => i.status === 'completed').length,
        savedCount: nextBucket.length,
        checklistCount: nextChecklists.length,
      };
      setCurrentUser((prev) => (prev ? { ...prev, ...counts } : prev));
      void syncProfileSummaryCounts(currentUser.id, counts).catch(() => {});
    },
    [currentUser],
  );

  // Keep document title synchronized with current screen and report GA4 page views
  useEffect(() => {
    let nextTitle = 'TrailRail — Community Stories';
    if (route === 'home') {
      nextTitle = 'TrailRail — Your First Adventure Starts Here';
    } else if (route === 'destination') {
      const customRoute = selectedCustomRouteId ? cloudTrailMaps[selectedCustomRouteId] : undefined;
      const trail = DESTINATIONS_BY_ID[selectedDestId];
      nextTitle = `TrailRail — ${customRoute ? customRoute.name : trail ? trail.name : 'Destination Detail'}`;
    } else if (route === 'checklist') {
      nextTitle = `TrailRail — ${activeChecklist.title} Checklist`;
    } else if (route === 'shared-checklist') {
      nextTitle = 'TrailRail — Shared Trek Checklist';
    } else if (route === 'budget') {
      nextTitle = 'TrailRail — Budget Planner Tool';
    } else if (route === 'dashboard') {
      nextTitle = 'TrailRail — Personal Dashboard';
    } else if (route === 'profile') {
      const target = viewedProfileId ? profileCache[viewedProfileId] : currentUser;
      nextTitle = `TrailRail — ${target ? target.displayName : 'Explorer Profile'}`;
    } else if (route === 'auth') {
      nextTitle = 'TrailRail — Sign In';
    }
    document.title = nextTitle;
    const pagePath =
      route === 'destination'
        ? `/destination/${selectedCustomRouteId || selectedDestId}`
        : route === 'dashboard'
          ? `/dashboard/${dashboardTab}`
          : route === 'profile'
            ? viewedProfileId
              ? `/profile/${viewedProfileId}`
              : '/profile'
            : route === 'shared-checklist'
              ? '/shared-checklist'
              : route === 'home'
                ? '/'
                : `/${route}`;
    trackPageView(pagePath, nextTitle);
  }, [
    route,
    selectedDestId,
    selectedCustomRouteId,
    cloudTrailMaps,
    dashboardTab,
    activeChecklist.title,
    viewedProfileId,
    profileCache,
    currentUser,
  ]);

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
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', `/${nextHash}`);
      } else if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      setRoute(nextRoute);
      scrollAfterRender(options?.sectionId);
    },
    [scrollAfterRender],
  );

  const pushSharedChecklist = useCallback(
    (shareId: string) => {
      const nextPath = `/shared-checklist/${encodeURIComponent(shareId)}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
      setSharedChecklistId(shareId);
      setRoute('shared-checklist');
      scrollAfterRender();
    },
    [scrollAfterRender],
  );

  // Sync browser back/forward navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseLocationRoute(window.location.pathname, window.location.hash);
      setRoute(parsed.route);
      if (parsed.destId) setSelectedDestId(parsed.destId);
      if (parsed.dashboardTab) setDashboardTab(parsed.dashboardTab);
      if (parsed.shareId) setSharedChecklistId(parsed.shareId);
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
        setAuthNotice('Sign in with Google to open your personal dashboard.');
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
    (_mode: 'login' | 'signup', notice: string | null = null) => {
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
        handleOpenAuth('login', 'Sign in with Google to access your personal dashboard.');
        return;
      }
      setDashboardTab(tab);
      pushRoute('dashboard', { dashboardTab: tab });
    },
    [currentUser, handleOpenAuth, pushRoute],
  );

  const handleOpenOwnProfile = useCallback(() => {
    if (!currentUser) {
      handleOpenAuth('login', 'Sign in with Google to customize your profile.');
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
      setSelectedCustomRouteId(null);
      setSelectedDestId(id);
      trackFeatureEvent('destination_view', { destId: id, route: 'destination', cooldownMs: 12_000 });
      pushRoute('destination', { destId: id });
    },
    [pushRoute],
  );

  const handleSelectCustomRoute = useCallback(
    (destId: string) => {
      setSelectedCustomRouteId(destId);
      setRoute('destination');
      trackFeatureEvent('destination_view', { destId, route: 'destination', cooldownMs: 12_000 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const userIsMapAdmin = Boolean(
    firebaseUser?.emailVerified && isMapAdmin(firebaseUser.email),
  );

  useEffect(() => {
    if (!userIsMapAdmin) {
      setAdminUnreadCount(0);
      return;
    }
    let cancelled = false;
    void fetchAdminNotifications()
      .then((rows) => {
        if (!cancelled) {
          setAdminUnreadCount(rows.filter((n) => !n.isRead).length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userIsMapAdmin]);

  const trailMapsByDest = useMemo(
    () => ({ ...DEFAULT_TRAIL_MAPS, ...cloudTrailMaps }),
    [cloudTrailMaps],
  );

  const customTrailMaps = useMemo(
    () =>
      Object.values(cloudTrailMaps).filter(
        (m) =>
          (m.published || userIsMapAdmin) &&
          !Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, m.destinationId),
      ),
    [cloudTrailMaps, userIsMapAdmin],
  );

  const handleOpenBudgetWithDest = useCallback(
    (id: DestinationId, days?: number) => {
      setBudgetPresetDest({ id, days });
      trackFeatureEvent('budget_calculator_use', { destId: id, route: 'budget' });
      pushRoute('budget');
    },
    [pushRoute],
  );

  // Google & Email/Password Auth handlers
  const handleGoogleSignIn = useCallback(async (): Promise<string | null> => {
    try {
      const { getAdditionalUserInfo, signInWithPopup } = await import('firebase/auth');
      const result = await signInWithPopup(auth, googleProvider);
      const additionalInfo = getAdditionalUserInfo(result);
      const { profile, isBrandNew } = await ensureCloudUserProfileWithMeta(result.user);
      const isNewGoogleAccount = Boolean(additionalInfo?.isNewUser || isBrandNew);
      trackAuthEvent(isNewGoogleAccount ? 'sign_up' : 'login', 'google', result.user.uid);
      setCurrentUser(profile);
      setProfileCache((prev) => ({ ...prev, [profile.id]: profile }));
      setPendingVerificationEmail(null);
      setAuthNotice(null);
      setDashboardTab('overview');
      void syncUserDirectoryAndNotify(result.user, profile, isBrandNew).catch(() => {});
      pushRoute('dashboard', { dashboardTab: 'overview' });
      return null;
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
      if (code === 'auth/popup-closed-by-user') {
        return 'Sign-in window was closed before completing login.';
      }
      if (code === 'auth/popup-blocked') {
        return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
      }
      return 'Unable to sign in with Google right now. Please try again.';
    }
  }, [pushRoute]);

  const handleEmailSignIn = useCallback(
    async (emailInput: string, passwordInput: string): Promise<string | null> => {
      try {
        const cred = await signInWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
        if (!cred.user.emailVerified) {
          setPendingVerificationEmail(cred.user.email ?? emailInput.trim());
          return null;
        }
        const { profile, isBrandNew } = await ensureCloudUserProfileWithMeta(cred.user);
        trackAuthEvent('login', 'email', cred.user.uid);
        setCurrentUser(profile);
        setProfileCache((prev) => ({ ...prev, [profile.id]: profile }));
        setPendingVerificationEmail(null);
        setAuthNotice(null);
        setDashboardTab('overview');
        void syncUserDirectoryAndNotify(cred.user, profile, isBrandNew).catch(() => {});
        pushRoute('dashboard', { dashboardTab: 'overview' });
        return null;
      } catch (err) {
        const code = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
        if (code === 'auth/operation-not-allowed') {
          return 'Email & Password sign-in is not yet enabled in Firebase Console. Use Continue with Google, or enable Email/Password under Authentication > Sign-in method.';
        }
        if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
          return 'Invalid email or password. Please check your credentials and try again.';
        }
        if (code === 'auth/too-many-requests') {
          return 'Too many attempts. Please wait a minute before trying again.';
        }
        return 'Unable to sign in with email right now. Please try again.';
      }
    },
    [pushRoute],
  );

  const handleEmailSignUp = useCallback(
    async (nameInput: string, emailInput: string, passwordInput: string): Promise<string | null> => {
      const cleanName = nameInput.trim().slice(0, 60);
      if (!cleanName) return 'Please enter your name.';
      try {
        const cred = await createUserWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        await sendEmailVerification(cred.user);
        trackAuthEvent('sign_up', 'email', cred.user.uid);
        setPendingVerificationEmail(cred.user.email ?? emailInput.trim());
        return null;
      } catch (err) {
        const code = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
        if (code === 'auth/operation-not-allowed') {
          return 'Email & Password signup is not yet enabled in Firebase Console. Use Continue with Google, or enable Email/Password under Authentication > Sign-in method.';
        }
        if (code === 'auth/email-already-in-use') {
          return 'An account already exists with this email. Switch to Email Sign In or Continue with Google.';
        }
        if (code === 'auth/weak-password') {
          return 'Please choose a stronger password (at least 6 characters).';
        }
        return 'Unable to create account right now. Please try again.';
      }
    },
    [],
  );

  const handleCheckVerification = useCallback(async (): Promise<string | null> => {
    const user = auth.currentUser;
    if (!user) {
      setPendingVerificationEmail(null);
      return 'Session expired. Please sign in again.';
    }
    try {
      await user.reload();
      await user.getIdToken(true);
      if (!user.emailVerified) {
        return 'Your email is not verified yet. Please click the verification link sent to your inbox.';
      }
      const { profile, isBrandNew } = await ensureCloudUserProfileWithMeta(user);
      trackAuthEvent('login', 'email', user.uid);
      setCurrentUser(profile);
      setProfileCache((prev) => ({ ...prev, [profile.id]: profile }));
      setPendingVerificationEmail(null);
      setAuthNotice(null);
      setDashboardTab('overview');
      void syncUserDirectoryAndNotify(user, profile, isBrandNew).catch(() => {});
      pushRoute('dashboard', { dashboardTab: 'overview' });
      return null;
    } catch {
      return 'Could not refresh verification status. Please check your connection and try again.';
    }
  }, [pushRoute]);

  const handleResendVerification = useCallback(async (): Promise<string | null> => {
    const user = auth.currentUser;
    if (!user) return 'Please sign in again first.';
    try {
      await sendEmailVerification(user);
      return null;
    } catch {
      return 'Unable to resend verification email right now. Wait a minute and try again.';
    }
  }, []);

  const handleCancelVerification = useCallback(() => {
    void signOut(auth).catch(() => {});
    setPendingVerificationEmail(null);
  }, []);

  const handleLogout = useCallback(() => {
    flushChecklistSync();
    void signOut(auth).catch(() => {});
    setCurrentUser(null);
    if (route === 'dashboard' || (route === 'profile' && !viewedProfileId)) {
      pushRoute('home');
    }
  }, [flushChecklistSync, route, viewedProfileId, pushRoute]);

  // Profile update handlers
  const handleUpdateProfile = useCallback(
    async (updates: {
      displayName: string;
      handle: string;
      tagline: string;
      city: string;
      state: string;
      country: string;
      avatar?: string;
      showProfilePublicly: boolean;
      showLocation: boolean;
    }): Promise<string | null> => {
      if (!currentUser) return 'You must be signed in to update your profile.';
      try {
        const saved = await saveCloudUserProfile(currentUser.id, currentUser.email, updates);
        const updatedProfile: CloudUserProfile = {
          ...currentUser,
          ...saved,
          privacy: {
            showProfilePublicly: updates.showProfilePublicly,
            showLocation: updates.showLocation,
          },
        };
        setCurrentUser(updatedProfile);
        setProfileCache((prev) => ({ ...prev, [currentUser.id]: updatedProfile }));

        const myPostIds = cloudPosts
          .filter((p) => p.authorId === currentUser.id)
          .map((p) => p.id);
        if (myPostIds.length > 0) {
          setCloudPosts((prev) =>
            prev.map((post) =>
              post.authorId === currentUser.id
                ? {
                    ...post,
                    authorName: saved.displayName,
                    handle: saved.handle,
                    authorAvatar: saved.avatar,
                  }
                : post,
            ),
          );
          void syncAuthorMetaOnPosts(currentUser.id, myPostIds, {
            authorName: saved.displayName,
            handle: saved.handle,
            authorAvatar: saved.avatar,
          }).catch(() => {});
        }
        return null;
      } catch (err) {
        return formatSyncError(err);
      }
    },
    [currentUser, cloudPosts],
  );

  const handleTogglePrivacy = useCallback(
    (field: 'showProfilePublicly' | 'showLocation', value: boolean) => {
      if (!currentUser) return;
      const nextPrivacy = { ...currentUser.privacy, [field]: value };
      void handleUpdateProfile({
        displayName: currentUser.displayName,
        handle: currentUser.handle,
        tagline: currentUser.tagline,
        city: currentUser.city,
        state: currentUser.state,
        country: currentUser.country,
        avatar: currentUser.avatar,
        showProfilePublicly: nextPrivacy.showProfilePublicly,
        showLocation: nextPrivacy.showLocation,
      }).then((err) => {
        if (err) setSyncError(err);
      });
    },
    [currentUser, handleUpdateProfile],
  );

  // Bucket List CRUD
  const handleToggleBucketDest = useCallback(
    (destId: DestinationId) => {
      if (!currentUser) {
        handleOpenAuth('login', 'Sign in with Google to save trails to your personal bucket list.');
        return;
      }
      const dest = DESTINATIONS_BY_ID[destId];
      if (!dest) return;
      const existing = cloudWorkspace.bucketList.find((item) => item.destId === destId);
      if (existing) {
        const nextBucket = cloudWorkspace.bucketList.filter((item) => item.id !== existing.id);
        setCloudWorkspace((prev) => ({ ...prev, bucketList: nextBucket }));
        pushSummaryCounts(nextBucket, cloudWorkspace.checklists);
        void deleteCloudBucketItem(currentUser.id, existing.id).catch((err) =>
          setSyncError(formatSyncError(err)),
        );
      } else {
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
        const nextBucket = [entry, ...cloudWorkspace.bucketList];
        setCloudWorkspace((prev) => ({ ...prev, bucketList: nextBucket }));
        pushSummaryCounts(nextBucket, cloudWorkspace.checklists);
        trackFeatureEvent('trip_planner_use', { destId, route: 'destination', detail: 'bucket_save' });
        void createCloudBucketItem(currentUser.id, entry, 0)
          .then(() =>
            nextBucket.length > 1
              ? reorderCloudBucketItems(
                  currentUser.id,
                  nextBucket.map((b) => b.id),
                )
              : undefined,
          )
          .catch((err) => setSyncError(formatSyncError(err)));
      }
    },
    [currentUser, cloudWorkspace, handleOpenAuth, pushSummaryCounts],
  );

  const handleAddBucketItem = useCallback(
    (item: Omit<BucketListItem, 'id' | 'createdAt'>) => {
      if (!currentUser) return;
      const entry: BucketListItem = {
        ...item,
        id: `bkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      const nextBucket = [entry, ...cloudWorkspace.bucketList];
      setCloudWorkspace((prev) => ({ ...prev, bucketList: nextBucket }));
      pushSummaryCounts(nextBucket, cloudWorkspace.checklists);
      void createCloudBucketItem(currentUser.id, entry, 0)
        .then(() =>
          nextBucket.length > 1
            ? reorderCloudBucketItems(
                currentUser.id,
                nextBucket.map((b) => b.id),
              )
            : undefined,
        )
        .catch((err) => setSyncError(formatSyncError(err)));
    },
    [currentUser, cloudWorkspace, pushSummaryCounts],
  );

  const handleUpdateBucketItem = useCallback(
    (
      id: string,
      updates: Partial<Pick<BucketListItem, 'status' | 'targetDate' | 'notes' | 'name' | 'location'>>,
    ) => {
      if (!currentUser) return;
      const nextBucket = cloudWorkspace.bucketList.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      );
      setCloudWorkspace((prev) => ({ ...prev, bucketList: nextBucket }));
      if (updates.status) {
        pushSummaryCounts(nextBucket, cloudWorkspace.checklists);
      }
      void updateCloudBucketItem(currentUser.id, id, updates).catch((err) =>
        setSyncError(formatSyncError(err)),
      );
    },
    [currentUser, cloudWorkspace, pushSummaryCounts],
  );

  const handleRemoveBucketItem = useCallback(
    (id: string) => {
      if (!currentUser) return;
      const nextBucket = cloudWorkspace.bucketList.filter((item) => item.id !== id);
      setCloudWorkspace((prev) => ({ ...prev, bucketList: nextBucket }));
      pushSummaryCounts(nextBucket, cloudWorkspace.checklists);
      void deleteCloudBucketItem(currentUser.id, id).catch((err) =>
        setSyncError(formatSyncError(err)),
      );
    },
    [currentUser, cloudWorkspace, pushSummaryCounts],
  );

  const handleMoveBucketItem = useCallback(
    (id: string, direction: 'up' | 'down') => {
      if (!currentUser) return;
      const idx = cloudWorkspace.bucketList.findIndex((i) => i.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= cloudWorkspace.bucketList.length) return;
      const nextBucket = [...cloudWorkspace.bucketList];
      const [moved] = nextBucket.splice(idx, 1);
      nextBucket.splice(targetIdx, 0, moved);
      setCloudWorkspace((prev) => ({ ...prev, bucketList: nextBucket }));
      void reorderCloudBucketItems(
        currentUser.id,
        nextBucket.map((b) => b.id),
      ).catch((err) => setSyncError(formatSyncError(err)));
    },
    [currentUser, cloudWorkspace.bucketList],
  );

  // Per-trek Checklist CRUD (Firestore for signed-in users, localStorage for guests)
  const mutateActiveChecklistItems = useCallback(
    (updater: (list: TrekChecklist) => { items: ChecklistItem[]; templateKey: ChecklistTemplateKey }) => {
      if (currentUser) {
        setCloudWorkspace((prev) => {
          const target =
            prev.checklists.find((l) => l.id === prev.activeChecklistId) ?? prev.checklists[0];
          const updated = updater(target);
          scheduleChecklistSync(currentUser.id, target.id, updated.items, updated.templateKey);
          return {
            ...prev,
            checklists: prev.checklists.map((l) =>
              l.id === target.id
                ? {
                    ...l,
                    items: updated.items,
                    templateKey: updated.templateKey,
                    updatedAt: new Date().toISOString(),
                  }
                : l,
            ),
          };
        });
      } else {
        updateGuestWorkspace((prev) => {
          const target =
            prev.checklists.find((l) => l.id === prev.activeChecklistId) ?? prev.checklists[0];
          const updated = updater(target);
          return {
            ...prev,
            checklists: prev.checklists.map((l) =>
              l.id === target.id
                ? {
                    ...l,
                    items: updated.items,
                    templateKey: updated.templateKey,
                    updatedAt: new Date().toISOString(),
                  }
                : l,
            ),
          };
        });
      }
    },
    [currentUser, scheduleChecklistSync, updateGuestWorkspace],
  );

  const handleSelectChecklist = useCallback(
    (id: string) => {
      flushChecklistSync();
      if (currentUser) {
        setCloudWorkspace((prev) => ({ ...prev, activeChecklistId: id }));
      } else {
        updateGuestWorkspace((prev) => ({ ...prev, activeChecklistId: id }));
      }
    },
    [currentUser, flushChecklistSync, updateGuestWorkspace],
  );

  const handleOpenChecklistById = useCallback(
    (id: string) => {
      handleSelectChecklist(id);
      pushRoute('checklist');
    },
    [handleSelectChecklist, pushRoute],
  );

  const addCreatedChecklist = useCallback(
    (created: TrekChecklist, shouldNavigate = false) => {
      flushChecklistSync();
      if (currentUser) {
        const nextChecklists = [created, ...cloudWorkspace.checklists];
        setCloudWorkspace((prev) => ({
          ...prev,
          checklists: nextChecklists,
          activeChecklistId: created.id,
        }));
        pushSummaryCounts(cloudWorkspace.bucketList, nextChecklists);
        void createCloudChecklist(currentUser.id, created).catch((err) =>
          setSyncError(formatSyncError(err)),
        );
      } else {
        updateGuestWorkspace((prev) => ({
          ...prev,
          checklists: [created, ...prev.checklists],
          activeChecklistId: created.id,
        }));
      }
      if (shouldNavigate) pushRoute('checklist');
    },
    [currentUser, cloudWorkspace, flushChecklistSync, pushSummaryCounts, updateGuestWorkspace, pushRoute],
  );

  const handleCreateDestChecklist = useCallback(
    (destId: DestinationId, customTitle?: string, targetDate = '') => {
      trackFeatureEvent('checklist_interaction', { destId, route: 'checklist', detail: 'create_dest' });
      addCreatedChecklist(createChecklistFromDestination(destId, customTitle, targetDate));
    },
    [addCreatedChecklist],
  );

  const handleOpenOrCreateDestChecklist = useCallback(
    (destId: DestinationId, customTitle?: string) => {
      const existing = workspace.checklists.find((l) => l.destId === destId);
      if (existing) {
        handleOpenChecklistById(existing.id);
        return;
      }
      addCreatedChecklist(createChecklistFromDestination(destId, customTitle), true);
    },
    [workspace.checklists, handleOpenChecklistById, addCreatedChecklist],
  );

  const handleOpenOrCreateNamedChecklist = useCallback(
    (title: string, targetDate = '') => {
      const existing = workspace.checklists.find(
        (l) => l.title.toLowerCase() === title.trim().toLowerCase(),
      );
      if (existing) {
        handleOpenChecklistById(existing.id);
        return;
      }
      addCreatedChecklist(createChecklistFromTemplate(title, 'standard', targetDate), true);
    },
    [workspace.checklists, handleOpenChecklistById, addCreatedChecklist],
  );

  const handleCreateCustomChecklist = useCallback(
    (
      title: string,
      template: ChecklistTemplateKey | 'blank',
      targetDate: string,
      notes: string,
      shouldNavigate = false,
    ) => {
      addCreatedChecklist(
        createChecklistFromTemplate(title, template, targetDate, notes),
        shouldNavigate,
      );
    },
    [addCreatedChecklist],
  );

  const handleUpdateChecklistMeta = useCallback(
    (id: string, updates: Partial<Pick<TrekChecklist, 'title' | 'targetDate' | 'notes'>>) => {
      if (currentUser) {
        const current = cloudWorkspace.checklists.find((l) => l.id === id);
        if (!current) return;
        const merged = {
          title: updates.title ?? current.title,
          targetDate: updates.targetDate ?? current.targetDate,
          notes: updates.notes ?? current.notes,
        };
        setCloudWorkspace((prev) => ({
          ...prev,
          checklists: prev.checklists.map((l) =>
            l.id === id ? { ...l, ...merged, updatedAt: new Date().toISOString() } : l,
          ),
        }));
        void updateCloudChecklistMeta(currentUser.id, id, merged).catch((err) =>
          setSyncError(formatSyncError(err)),
        );
      } else {
        updateGuestWorkspace((prev) => ({
          ...prev,
          checklists: prev.checklists.map((l) =>
            l.id === id ? { ...l, ...updates, updatedAt: new Date().toISOString() } : l,
          ),
        }));
      }
    },
    [currentUser, cloudWorkspace.checklists, updateGuestWorkspace],
  );

  const handleDuplicateChecklist = useCallback(
    (id: string) => {
      const source = workspace.checklists.find((l) => l.id === id);
      if (!source) return;
      const copy: TrekChecklist = {
        ...source,
        id: `chk-copy-${Date.now()}`,
        title: `${source.title} (Copy)`,
        items: source.items.map((item, idx) => ({ ...item, id: Date.now() + idx })),
        updatedAt: new Date().toISOString(),
      };
      addCreatedChecklist(copy);
    },
    [workspace.checklists, addCreatedChecklist],
  );

  const handleDeleteChecklist = useCallback(
    (id: string) => {
      if (workspace.checklists.length <= 1) return;
      flushChecklistSync();
      const remaining = workspace.checklists.filter((l) => l.id !== id);
      const nextActive = workspace.activeChecklistId === id ? remaining[0].id : workspace.activeChecklistId;
      if (currentUser) {
        setCloudWorkspace((prev) => ({
          ...prev,
          checklists: remaining,
          activeChecklistId: nextActive,
        }));
        pushSummaryCounts(cloudWorkspace.bucketList, remaining);
        void deleteCloudChecklist(currentUser.id, id).catch((err) =>
          setSyncError(formatSyncError(err)),
        );
      } else {
        updateGuestWorkspace((prev) => ({
          ...prev,
          checklists: remaining,
          activeChecklistId: nextActive,
        }));
      }
    },
    [workspace, currentUser, cloudWorkspace.bucketList, flushChecklistSync, pushSummaryCounts, updateGuestWorkspace],
  );

  const handleApplyTemplateToActive = useCallback(
    (nextKey: ChecklistTemplateKey) => {
      mutateActiveChecklistItems(() => ({
        templateKey: nextKey,
        items: normalizeChecklistItems(
          CHECKLIST_TEMPLATES[nextKey].map((item, idx) => ({ ...item, id: Date.now() + idx })),
        ),
      }));
    },
    [mutateActiveChecklistItems],
  );

  const handleToggleChecklistItem = useCallback(
    (id: number) => {
      trackFeatureEvent('checklist_interaction', {
        destId: activeChecklist.destId ?? '',
        route,
        detail: 'toggle_item',
        cooldownMs: 25_000,
      });
      mutateActiveChecklistItems((list) => ({
        templateKey: list.templateKey,
        items: list.items.map((item) =>
          item.id === id ? { ...item, packed: !item.packed } : item,
        ),
      }));
    },
    [mutateActiveChecklistItems, activeChecklist.destId, route],
  );

  const handleAddChecklistItem = useCallback(
    (
      name: string,
      category: Exclude<ChecklistCategory, 'All'>,
      quantity: number,
      notes: string,
    ) => {
      mutateActiveChecklistItems((list) => ({
        templateKey: list.templateKey,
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
        ].slice(0, 150),
      }));
    },
    [mutateActiveChecklistItems],
  );

  const handleUpdateChecklistItem = useCallback(
    (
      id: number,
      updates: Partial<Pick<ChecklistItem, 'name' | 'category' | 'quantity' | 'notes'>>,
    ) => {
      mutateActiveChecklistItems((list) => ({
        templateKey: list.templateKey,
        items: list.items.map((item) => (item.id === id ? { ...item, ...updates } : item)),
      }));
    },
    [mutateActiveChecklistItems],
  );

  const handleRemoveChecklistItem = useCallback(
    (id: number) => {
      mutateActiveChecklistItems((list) => ({
        templateKey: list.templateKey,
        items: list.items.filter((item) => item.id !== id),
      }));
    },
    [mutateActiveChecklistItems],
  );

  const handleSetAllPacked = useCallback(
    (packed: boolean) => {
      mutateActiveChecklistItems((list) => ({
        templateKey: list.templateKey,
        items: list.items.map((item) => ({ ...item, packed })),
      }));
    },
    [mutateActiveChecklistItems],
  );

  // Community Post, Like & Comment handlers
  const handleAddStory = useCallback(
    (story: CommunityStory) => {
      if (!currentUser) return;
      const cloudPost: CloudPost = {
        ...story,
        authorId: currentUser.id,
        authorName: currentUser.displayName,
        handle: currentUser.handle,
        authorAvatar: currentUser.avatar,
        isCloud: true,
        likesCount: 0,
        commentsCount: 0,
        likedByMe: false,
        likes: [],
        comments: [],
        commentsLoaded: true,
        createdAtMs: Date.now(),
      };
      setCloudPosts((prev) => [cloudPost, ...prev]);
      void createCloudPost(cloudPost, currentUser.id).catch((err) => {
        setSyncError(formatSyncError(err));
        setCloudPosts((prev) => prev.filter((p) => p.id !== cloudPost.id));
      });
    },
    [currentUser],
  );

  const handleUpdateStory = useCallback(
    (
      storyId: string,
      updates: Partial<
        Pick<CommunityStory, 'title' | 'quote' | 'date' | 'spend' | 'rating' | 'image'>
      >,
    ) => {
      setCloudPosts((prev) =>
        prev.map((post) => (post.id === storyId ? { ...post, ...updates } : post)),
      );
      void updateCloudPost(storyId, updates).catch((err) => setSyncError(formatSyncError(err)));
    },
    [],
  );

  const handleDeleteStory = useCallback((storyId: string) => {
    setCloudPosts((prev) => prev.filter((post) => post.id !== storyId));
    void deleteCloudPost(storyId).catch((err) => setSyncError(formatSyncError(err)));
  }, []);

  const handleToggleLike = useCallback(
    (storyId: string) => {
      if (!currentUser) return;
      const targetCloud = cloudPosts.find((p) => p.id === storyId);
      if (targetCloud) {
        const wasLiked = targetCloud.likedByMe;
        setCloudPosts((prev) =>
          prev.map((p) =>
            p.id === storyId
              ? {
                  ...p,
                  likedByMe: !wasLiked,
                  likesCount: Math.max(0, p.likesCount + (wasLiked ? -1 : 1)),
                }
              : p,
          ),
        );
        void toggleCloudPostLike(storyId, currentUser.id, wasLiked).catch((err) => {
          setSyncError(formatSyncError(err));
          setCloudPosts((prev) =>
            prev.map((p) =>
              p.id === storyId
                ? {
                    ...p,
                    likedByMe: wasLiked,
                    likesCount: targetCloud.likesCount,
                  }
                : p,
            ),
          );
        });
        return;
      }

      // Local-only showcase sample story interaction
      setSampleStories((prev) =>
        prev.map((st) => {
          if (st.id !== storyId) return st;
          const wasLiked = Boolean(st.likedByMe);
          return {
            ...st,
            likedByMe: !wasLiked,
            likesCount: Math.max(0, (st.likesCount ?? 0) + (wasLiked ? -1 : 1)),
          };
        }),
      );
    },
    [currentUser, cloudPosts],
  );

  const handleExpandComments = useCallback(
    (storyId: string) => {
      const target = cloudPosts.find((p) => p.id === storyId);
      if (!target || target.commentsLoaded) return;
      void fetchPostComments(storyId)
        .then((comments) => {
          setCloudPosts((prev) =>
            prev.map((p) => (p.id === storyId ? { ...p, comments, commentsLoaded: true } : p)),
          );
        })
        .catch((err) => setSyncError(formatSyncError(err)));
    },
    [cloudPosts],
  );

  const handleAddComment = useCallback(
    (storyId: string, text: string) => {
      if (!currentUser) return;
      const commentId = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const comment: PostComment = {
        id: commentId,
        authorId: currentUser.id,
        authorName: currentUser.displayName,
        authorHandle: currentUser.handle,
        authorAvatar: currentUser.avatar,
        text: text.trim().slice(0, 400),
        createdAt: formatShortDate(),
      };

      const isCloudPost = cloudPosts.some((p) => p.id === storyId);
      if (isCloudPost) {
        setCloudPosts((prev) =>
          prev.map((p) =>
            p.id === storyId
              ? {
                  ...p,
                  comments: [...(p.comments ?? []), comment],
                  commentsCount: p.commentsCount + 1,
                  commentsLoaded: true,
                }
              : p,
          ),
        );
        void addCloudPostComment(storyId, commentId, currentUser, comment.text).catch((err) => {
          setSyncError(formatSyncError(err));
          setCloudPosts((prev) =>
            prev.map((p) =>
              p.id === storyId
                ? {
                    ...p,
                    comments: (p.comments ?? []).filter((c) => c.id !== commentId),
                    commentsCount: Math.max(0, p.commentsCount - 1),
                  }
                : p,
            ),
          );
        });
        return;
      }

      setSampleStories((prev) =>
        prev.map((st) =>
          st.id === storyId
            ? {
                ...st,
                comments: [...(st.comments ?? []), comment],
                commentsCount: (st.commentsCount ?? 0) + 1,
              }
            : st,
        ),
      );
    },
    [currentUser, cloudPosts],
  );

  const handleDeleteComment = useCallback(
    (storyId: string, commentId: string) => {
      const isCloudPost = cloudPosts.some((p) => p.id === storyId);
      if (isCloudPost) {
        setCloudPosts((prev) =>
          prev.map((p) =>
            p.id === storyId
              ? {
                  ...p,
                  comments: (p.comments ?? []).filter((c) => c.id !== commentId),
                  commentsCount: Math.max(0, p.commentsCount - 1),
                }
              : p,
          ),
        );
        void deleteCloudPostComment(storyId, commentId).catch((err) =>
          setSyncError(formatSyncError(err)),
        );
        return;
      }

      setSampleStories((prev) =>
        prev.map((st) =>
          st.id === storyId
            ? {
                ...st,
                comments: (st.comments ?? []).filter((c) => c.id !== commentId),
                commentsCount: Math.max(0, (st.commentsCount ?? 0) - 1),
              }
            : st,
        ),
      );
    },
    [cloudPosts],
  );

  const currentUserPosts = useMemo(
    () => (currentUser ? cloudPosts.filter((s) => s.authorId === currentUser.id) : []),
    [cloudPosts, currentUser],
  );

  const profileTarget: CloudUserProfile | null = viewedProfileId
    ? (profileCache[viewedProfileId] ?? null)
    : currentUser;
  const isViewingOwnProfile = Boolean(currentUser && profileTarget?.id === currentUser.id);
  const profilePosts = useMemo(
    () => (profileTarget ? cloudPosts.filter((s) => s.authorId === profileTarget.id) : []),
    [cloudPosts, profileTarget],
  );

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body overflow-x-clip">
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

      <OfflineBanner onNavigate={navigate} />

      {syncError && (
        <div
          role="alert"
          className="bg-error/15 border-b border-error/40 text-error px-gutter-md py-2.5"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-gutter-sm font-body text-body-sm">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              aria-label="Dismiss error banner"
              className="shrink-0 hover:opacity-80 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {route === 'home' && (
        <HomePage
          checklistItems={activeChecklist.items}
          onToggleChecklistItem={handleToggleChecklistItem}
          stories={allStories}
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
          customRouteId={selectedCustomRouteId}
          trailMapsByDest={trailMapsByDest}
          customTrailMaps={customTrailMaps}
          themeMode={themeMode}
          currentUser={currentUser}
          isAdmin={userIsMapAdmin}
          isSavedInBucket={savedDestIds.has(selectedDestId)}
          onToggleBucketDest={handleToggleBucketDest}
          onSelectDestination={handleSelectDestination}
          onSelectCustomRoute={handleSelectCustomRoute}
          onNavigate={navigate}
          onOpenAuth={(mode) => handleOpenAuth(mode)}
          onOpenPhoto={setLightboxPhoto}
          onOpenAdminMaps={() => handleOpenDashboard('map-manager')}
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
          onShareChecklist={(list) => setShareModalChecklist(list)}
          onNavigate={navigate}
        />
      )}

      {route === 'shared-checklist' && (
        <SharedChecklistPage
          shareId={sharedChecklistId}
          onCreateOwnChecklist={() => navigate('checklist')}
          onGoHome={() => navigate('home')}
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
          stories={allStories}
          onAddStory={handleAddStory}
          onDeleteStory={handleDeleteStory}
          onToggleLike={handleToggleLike}
          onExpandComments={handleExpandComments}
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
          notice={authNotice}
          pendingVerificationEmail={pendingVerificationEmail}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onCheckVerification={handleCheckVerification}
          onResendVerification={handleResendVerification}
          onCancelVerification={handleCancelVerification}
          onNavigate={navigate}
        />
      )}

      {route === 'dashboard' && currentUser && (
        <DashboardPage
          user={currentUser}
          isAdmin={userIsMapAdmin}
          adminUnreadCount={adminUnreadCount}
          onAdminUnreadCountChange={setAdminUnreadCount}
          cloudTrailMaps={cloudTrailMaps}
          onTrailMapsChanged={(rows) => {
            const next: Record<string, TrailMapRecord> = {};
            for (const r of rows) {
              if (r.published || userIsMapAdmin) {
                next[r.destinationId] = r;
              }
            }
            setCloudTrailMaps(next);
          }}
          onPreviewTrailMap={(destId) => {
            if (isDestinationId(destId)) {
              setSelectedCustomRouteId(null);
              setSelectedDestId(destId);
              navigate('destination', 'trail-maps');
            } else {
              setSelectedCustomRouteId(destId);
              setRoute('destination');
              window.setTimeout(() => {
                document
                  .getElementById('trail-maps')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }
          }}
          activeTab={dashboardTab}
          onChangeTab={(tab) => {
            setDashboardTab(tab);
            pushRoute('dashboard', { dashboardTab: tab });
          }}
          bucketList={cloudWorkspace.bucketList}
          checklists={cloudWorkspace.checklists}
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
          onShareChecklist={(list) => setShareModalChecklist(list)}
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
          notice="Sign in with Google or verified email to open your personal dashboard."
          pendingVerificationEmail={pendingVerificationEmail}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onCheckVerification={handleCheckVerification}
          onResendVerification={handleResendVerification}
          onCancelVerification={handleCancelVerification}
          onNavigate={navigate}
        />
      )}

      {route === 'profile' && (
        <ProfilePage
          profile={profileTarget}
          isOwnProfile={isViewingOwnProfile}
          posts={profilePosts}
          completedCount={
            isViewingOwnProfile
              ? cloudWorkspace.bucketList.filter((i) => i.status === 'completed').length
              : (profileTarget?.completedCount ?? 0)
          }
          savedCount={
            isViewingOwnProfile
              ? cloudWorkspace.bucketList.length
              : (profileTarget?.savedCount ?? 0)
          }
          checklistCount={
            isViewingOwnProfile
              ? cloudWorkspace.checklists.length
              : (profileTarget?.checklistCount ?? 0)
          }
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

      <MakuChatbot
        firebaseUser={firebaseUser}
        currentUser={currentUser}
        route={route}
        activeDestId={selectedDestId}
        activeCustomRoute={
          selectedCustomRouteId ? (trailMapsByDest[selectedCustomRouteId] ?? null) : null
        }
        bucketList={workspace.bucketList}
        checklists={workspace.checklists}
        publishedPostCount={currentUserPosts.length}
        onSelectDestination={handleSelectDestination}
        onOpenTrailMap={(destId) => {
          setSelectedCustomRouteId(null);
          setSelectedDestId(destId);
          pushRoute('destination', { destId, sectionId: 'trail-maps' });
        }}
        onOpenChecklist={(destId) => {
          if (destId) {
            handleOpenOrCreateDestChecklist(destId);
          } else {
            navigate('checklist');
          }
        }}
        onOpenBudget={(destId) => {
          if (destId) {
            handleOpenBudgetWithDest(destId);
          } else {
            navigate('budget');
          }
        }}
        onOpenDashboard={(tab) => handleOpenDashboard(tab ?? 'overview')}
        onNavigate={navigate}
        onOpenAuth={() =>
          handleOpenAuth(
            'login',
            'Sign in with Google so MAKU can tailor trekking advice to your bucket list and gear checklists.',
          )
        }
      />

      {shareModalChecklist && (
        <ShareChecklistModal
          checklist={shareModalChecklist}
          currentUser={currentUser}
          onClose={() => setShareModalChecklist(null)}
          onRequireAuth={() => {
            setShareModalChecklist(null);
            handleOpenAuth(
              'login',
              'Sign in with Google or verified email to generate a public shareable checklist link.',
            );
          }}
          onPreviewSharedLink={(id) => {
            setShareModalChecklist(null);
            pushSharedChecklist(id);
          }}
        />
      )}

      <PhotoLightbox photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
