import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import {
  ACCENT_PRESETS,
  formatLocation,
  type AccentPreset,
  type BucketCategory,
  type BucketListItem,
  type BucketStatus,
  type DashboardTab,
  type ThemeMode,
  type TrekChecklist,
  type UserProfile,
} from '../data/accountStore';
import {
  DESTINATIONS,
  DESTINATIONS_BY_ID,
  IMAGES,
  type ChecklistTemplateKey,
  type CommunityStory,
  type DestinationId,
  type DifficultyLevel,
  type GalleryPhoto,
  type RouteName,
} from '../data/trailData';
import type { TrailMapRecord } from '../data/trailMapsData';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { UserAvatar } from '../components/UserAvatar';
import { TrailImage } from '../components/TrailImage';
import { AdminTrailMapsPanel } from '../components/maps/AdminTrailMapsPanel';
import { AdminDashboardPanel } from '../components/admin/AdminDashboardPanel';

interface DashboardPageProps {
  user: UserProfile;
  isAdmin?: boolean;
  adminUnreadCount?: number;
  onAdminUnreadCountChange?: (count: number) => void;
  cloudTrailMaps?: Record<string, TrailMapRecord>;
  onTrailMapsChanged?: (updatedAll: TrailMapRecord[]) => void;
  onPreviewTrailMap?: (destinationId: string) => void;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  bucketList: BucketListItem[];
  checklists: TrekChecklist[];
  userPosts: CommunityStory[];
  themeMode: ThemeMode;
  accentPreset: AccentPreset;
  onChangeTheme: (mode: ThemeMode) => void;
  onChangeAccent: (accent: AccentPreset) => void;
  onAddBucketItem: (item: Omit<BucketListItem, 'id' | 'createdAt'>) => void;
  onUpdateBucketItem: (
    id: string,
    updates: Partial<Pick<BucketListItem, 'status' | 'targetDate' | 'notes' | 'name' | 'location'>>,
  ) => void;
  onRemoveBucketItem: (id: string) => void;
  onMoveBucketItem: (id: string, direction: 'up' | 'down') => void;
  onOpenChecklist: (checklistId: string) => void;
  onOpenOrCreateDestChecklist: (destId: DestinationId, title?: string) => void;
  onOpenOrCreateNamedChecklist: (title: string, targetDate?: string) => void;
  onCreateCustomChecklist: (
    title: string,
    template: ChecklistTemplateKey | 'blank',
    targetDate: string,
    notes: string,
  ) => void;
  onDeleteChecklist: (checklistId: string) => void;
  onShareChecklist?: (checklist: TrekChecklist) => void;
  onAddStory: (story: CommunityStory) => void;
  onUpdateStory: (
    storyId: string,
    updates: Partial<Pick<CommunityStory, 'title' | 'quote' | 'date' | 'spend' | 'rating' | 'image'>>,
  ) => void;
  onDeleteStory: (storyId: string) => void;
  onTogglePrivacy: (field: 'showProfilePublicly' | 'showLocation', value: boolean) => void;
  onSelectDestination: (id: DestinationId) => void;
  onOpenPhoto: (photo: GalleryPhoto) => void;
  onOpenOwnProfile: () => void;
  onNavigate: (route: RouteName, sectionId?: string) => void;
  onLogout: () => void;
}

const STATUS_LABELS: Record<BucketStatus, string> = {
  saved: 'Saved for Future',
  planned: 'Planned',
  completed: 'Completed',
};

const TABS: Array<{ id: DashboardTab; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview', icon: 'space_dashboard' },
  { id: 'bucket-list', label: 'Bucket List', icon: 'bookmark' },
  { id: 'checklists', label: 'Trek Checklists', icon: 'checklist' },
  { id: 'my-posts', label: 'My Posts', icon: 'article' },
  { id: 'profile', label: 'Settings', icon: 'tune' },
];

export function DashboardPage({
  user,
  isAdmin = false,
  adminUnreadCount = 0,
  onAdminUnreadCountChange,
  cloudTrailMaps = {},
  onTrailMapsChanged,
  onPreviewTrailMap,
  activeTab,
  onChangeTab,
  bucketList,
  checklists,
  userPosts,
  themeMode,
  accentPreset,
  onChangeTheme,
  onChangeAccent,
  onAddBucketItem,
  onUpdateBucketItem,
  onRemoveBucketItem,
  onMoveBucketItem,
  onOpenChecklist,
  onOpenOrCreateDestChecklist,
  onOpenOrCreateNamedChecklist,
  onCreateCustomChecklist,
  onDeleteChecklist,
  onShareChecklist,
  onAddStory,
  onUpdateStory,
  onDeleteStory,
  onTogglePrivacy,
  onSelectDestination,
  onOpenPhoto,
  onOpenOwnProfile,
  onNavigate,
  onLogout,
}: DashboardPageProps) {
  // Bucket list filters & add form
  const [bucketFilter, setBucketFilter] = useState<'all' | BucketStatus>('all');
  const [bucketSearch, setBucketSearch] = useState('');
  const [showAddBucket, setShowAddBucket] = useState(false);
  const [bucketSource, setBucketSource] = useState<'catalog' | 'custom'>('catalog');
  const [bucketDestId, setBucketDestId] = useState<DestinationId>('sandakphu');
  const [bucketName, setBucketName] = useState('');
  const [bucketLocation, setBucketLocation] = useState('');
  const [bucketCategory, setBucketCategory] = useState<BucketCategory>('Trek');
  const [bucketDifficulty, setBucketDifficulty] = useState<DifficultyLevel>('Moderate');
  const [bucketStatus, setBucketStatus] = useState<BucketStatus>('planned');
  const [bucketTargetDate, setBucketTargetDate] = useState('');
  const [bucketNotes, setBucketNotes] = useState('');
  const [editingBucketId, setEditingBucketId] = useState<string | null>(null);
  const [editBucketNotes, setEditBucketNotes] = useState('');
  const [editBucketDate, setEditBucketDate] = useState('');

  // New checklist form
  const [showNewChecklist, setShowNewChecklist] = useState(false);
  const [newListMode, setNewListMode] = useState<'destination' | 'custom'>('destination');
  const [newListDestId, setNewListDestId] = useState<DestinationId>('sandakphu');
  const [newListTitle, setNewListTitle] = useState('');
  const [newListTemplate, setNewListTemplate] = useState<ChecklistTemplateKey | 'blank'>('standard');
  const [newListDate, setNewListDate] = useState('');
  const [newListNotes, setNewListNotes] = useState('');
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);

  // My Posts inline composer & edit
  const [showPostComposer, setShowPostComposer] = useState(false);
  const [postDestId, setPostDestId] = useState<DestinationId | 'custom'>('sandakphu');
  const [postCustomDest, setPostCustomDest] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [postDate, setPostDate] = useState('');
  const [postSpend, setPostSpend] = useState('');
  const [postRating, setPostRating] = useState('5.0');
  const [postQuote, setPostQuote] = useState('');
  const [postPhoto, setPostPhoto] = useState<string | null>(null);
  const [postPhotoError, setPostPhotoError] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostQuote, setEditPostQuote] = useState('');
  const [editPostDate, setEditPostDate] = useState('');
  const [editPostSpend, setEditPostSpend] = useState('');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);

  const bucketCounts = useMemo(
    () => ({
      total: bucketList.length,
      saved: bucketList.filter((i) => i.status === 'saved').length,
      planned: bucketList.filter((i) => i.status === 'planned').length,
      completed: bucketList.filter((i) => i.status === 'completed').length,
    }),
    [bucketList],
  );

  const totalEngagement = useMemo(
    () =>
      userPosts.reduce(
        (acc, p) => ({
          likes: acc.likes + (p.likesCount ?? p.likes?.length ?? 0),
          comments: acc.comments + (p.commentsCount ?? p.comments?.length ?? 0),
        }),
        { likes: 0, comments: 0 },
      ),
    [userPosts],
  );

  const filteredBucket = useMemo(() => {
    const q = bucketSearch.trim().toLowerCase();
    return bucketList.filter((item) => {
      if (bucketFilter !== 'all' && item.status !== bucketFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [bucketList, bucketFilter, bucketSearch]);

  const formattedLocation = formatLocation(user);

  const handleBucketSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (bucketSource === 'catalog') {
      const dest = DESTINATIONS_BY_ID[bucketDestId];
      if (!dest) return;
      onAddBucketItem({
        destId: dest.id,
        name: dest.name,
        location: `${dest.state}, India`,
        category: bucketCategory,
        difficulty: dest.difficulty,
        status: bucketStatus,
        targetDate: bucketTargetDate.trim() || dest.seasonLabel,
        notes: bucketNotes.trim(),
        image: dest.image,
      });
    } else {
      const trimmedName = bucketName.trim();
      if (!trimmedName) return;
      onAddBucketItem({
        name: trimmedName,
        location: bucketLocation.trim() || 'India',
        category: bucketCategory,
        difficulty: bucketDifficulty,
        status: bucketStatus,
        targetDate: bucketTargetDate.trim(),
        notes: bucketNotes.trim(),
        image: IMAGES.campsite,
      });
    }
    setBucketName('');
    setBucketLocation('');
    setBucketTargetDate('');
    setBucketNotes('');
    setShowAddBucket(false);
  };

  const handleCreateChecklistSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (newListMode === 'destination') {
      onOpenOrCreateDestChecklist(newListDestId, newListTitle.trim() || undefined);
    } else {
      const trimmed = newListTitle.trim();
      if (!trimmed) return;
      onCreateCustomChecklist(trimmed, newListTemplate, newListDate, newListNotes);
    }
    setNewListTitle('');
    setNewListDate('');
    setNewListNotes('');
    setShowNewChecklist(false);
  };

  const handlePostPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostPhotoError(null);
    try {
      const resized = await resizeImageToDataUrl(file, 820, 0.72, 225000);
      setPostPhoto(resized);
    } catch (err) {
      setPostPhotoError(err instanceof Error ? err.message : 'Unable to upload image.');
    }
  };

  const handleCreatePostSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedQuote = postQuote.trim();
    const trimmedDate = postDate.trim();
    if (!trimmedQuote || !trimmedDate) return;

    const isCustom = postDestId === 'custom';
    const dest = isCustom ? DESTINATIONS_BY_ID.sandakphu : DESTINATIONS_BY_ID[postDestId];
    const destLabel = isCustom ? postCustomDest.trim() || 'Custom Mountain Trail' : dest.name;
    const formattedSpend = Math.max(0, Number(postSpend) || 0).toLocaleString('en-IN');

    onAddStory({
      id: `post-${Date.now()}`,
      authorId: user.id,
      authorName: user.displayName,
      authorAvatar: user.avatar,
      handle: user.handle,
      title: postTitle.trim() || undefined,
      destId: dest.id,
      dest: destLabel,
      state: isCustom ? 'Other' : dest.state,
      date: trimmedDate,
      spend: formattedSpend,
      rating: postRating,
      image: postPhoto || dest.image,
      quote: trimmedQuote,
      likes: [],
      comments: [],
      createdAt: new Date().toISOString(),
    });

    setPostTitle('');
    setPostCustomDest('');
    setPostDate('');
    setPostSpend('');
    setPostRating('5.0');
    setPostQuote('');
    setPostPhoto(null);
    setShowPostComposer(false);
  };

  const startEditPost = (post: CommunityStory) => {
    setEditingPostId(post.id);
    setEditPostTitle(post.title ?? '');
    setEditPostQuote(post.quote.replace(/^[“"]|[”"]$/g, ''));
    setEditPostDate(post.date);
    setEditPostSpend(post.spend.replace(/,/g, ''));
  };

  const saveEditPost = (postId: string) => {
    const trimmedQuote = editPostQuote.trim();
    if (!trimmedQuote) return;
    onUpdateStory(postId, {
      title: editPostTitle.trim() || undefined,
      quote: trimmedQuote,
      date: editPostDate.trim() || 'Recent',
      spend: Math.max(0, Number(editPostSpend) || 0).toLocaleString('en-IN'),
    });
    setEditingPostId(null);
  };

  return (
    <main className="flex-1">
      {/* Top Personal Header */}
      <section className="bg-surface-container-low border-b border-outline-variant py-gutter-xl">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <UserAvatar src={user.avatar} name={user.displayName} size="lg" />
              <div className="min-w-0">
                <span className="font-body text-label-sm text-primary uppercase tracking-wider">
                  Personal Dashboard
                </span>
                <h1 className="font-headline text-headline-lg-mobile md:text-headline-md text-on-surface truncate">
                  Welcome back, {user.displayName}
                </h1>
                <p className="font-body text-body-sm text-on-surface-variant truncate">
                  {user.handle}
                  {formattedLocation ? ` • ${formattedLocation}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={onOpenOwnProfile}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  person
                </span>
                <span>My Profile</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-md bg-surface-container border border-outline-variant text-on-surface hover:text-error font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  logout
                </span>
                <span>Log Out</span>
              </button>
            </div>
          </div>

          {/* Dashboard Tab Navigation */}
          <nav
            aria-label="Dashboard sections"
            className="flex flex-wrap items-center gap-gutter-xs border-t border-outline-variant pt-gutter-md"
          >
            {(isAdmin
              ? [
                  ...TABS,
                  { id: 'admin-console' as DashboardTab, label: 'Admin Console', icon: 'admin_panel_settings' },
                  { id: 'map-manager' as DashboardTab, label: 'Map Manager', icon: 'edit_location_alt' },
                ]
              : TABS
            ).map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => onChangeTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md font-body text-label-lg transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-lowest/70 text-on-surface-variant border border-outline-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  {tab.id === 'bucket-list' && (
                    <span className="text-label-sm opacity-80 tabular-nums">
                      ({bucketCounts.total})
                    </span>
                  )}
                  {tab.id === 'checklists' && (
                    <span className="text-label-sm opacity-80 tabular-nums">
                      ({checklists.length})
                    </span>
                  )}
                  {tab.id === 'my-posts' && (
                    <span className="text-label-sm opacity-80 tabular-nums">
                      ({userPosts.length})
                    </span>
                  )}
                  {tab.id === 'admin-console' && adminUnreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-secondary text-on-secondary text-[11px] font-semibold leading-none tabular-nums">
                      {adminUnreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="flex flex-col gap-gutter-xl">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <button
                type="button"
                onClick={() => onChangeTab('bucket-list')}
                className="text-left rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg transition-colors cursor-pointer"
              >
                <span className="font-body text-label-sm text-on-surface-variant">Bucket List</span>
                <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                  {bucketCounts.total}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {bucketCounts.planned} planned • {bucketCounts.completed} completed
                </span>
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('checklists')}
                className="text-left rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg transition-colors cursor-pointer"
              >
                <span className="font-body text-label-sm text-on-surface-variant">
                  Trek Checklists
                </span>
                <p className="font-headline text-headline-lg text-primary tabular-nums mt-1">
                  {checklists.length}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Customised per destination
                </span>
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('my-posts')}
                className="text-left rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg transition-colors cursor-pointer"
              >
                <span className="font-body text-label-sm text-on-surface-variant">My Posts</span>
                <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                  {userPosts.length}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {totalEngagement.likes} likes • {totalEngagement.comments} comments
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenOwnProfile}
                className="text-left rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg transition-colors cursor-pointer"
              >
                <span className="font-body text-label-sm text-on-surface-variant">
                  Profile Status
                </span>
                <p className="font-headline text-headline-sm text-on-surface mt-2">
                  {user.privacy.showProfilePublicly ? 'Public Explorer' : 'Private Profile'}
                </p>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {user.privacy.showLocation ? 'Location visible' : 'Location hidden'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl">
              {/* Bucket List Snapshot */}
              <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Recent Bucket List
                  </h2>
                  <button
                    type="button"
                    onClick={() => onChangeTab('bucket-list')}
                    className="font-body text-label-lg text-primary hover:underline cursor-pointer"
                  >
                    Manage all
                  </button>
                </div>
                {bucketList.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant py-4">
                    No trails saved yet. Add Himalayan destinations from Explore or create your own
                    bucket list entry.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-gutter-sm">
                    {bucketList.slice(0, 4).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant/70"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-title-md text-on-surface truncate">
                            {item.name}
                          </p>
                          <p className="font-body text-body-sm text-on-surface-variant truncate">
                            {item.location}
                            {item.targetDate ? ` • ${item.targetDate}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-md font-body text-label-sm whitespace-nowrap shrink-0 ${
                            item.status === 'completed'
                              ? 'bg-primary text-on-primary'
                              : item.status === 'planned'
                                ? 'bg-secondary-container text-on-secondary-container'
                                : 'bg-surface-container text-on-surface'
                          }`}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Trek Checklists Snapshot */}
              <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Active Gear Checklists
                  </h2>
                  <button
                    type="button"
                    onClick={() => onChangeTab('checklists')}
                    className="font-body text-label-lg text-primary hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <ul className="flex flex-col gap-gutter-sm">
                  {checklists.slice(0, 4).map((list) => {
                    const total = list.items.length;
                    const packed = list.items.filter((i) => i.packed).length;
                    const pct = total === 0 ? 0 : Math.round((packed / total) * 100);
                    return (
                      <li key={list.id}>
                        <button
                          type="button"
                          onClick={() => onOpenChecklist(list.id)}
                          className="w-full text-left p-3 rounded-md bg-surface-container-low border border-outline-variant/70 hover:border-primary transition-colors flex flex-col gap-1.5 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-body text-title-md text-on-surface truncate">
                              {list.title}
                            </span>
                            <span className="font-mono text-label-sm text-primary tabular-nums shrink-0">
                              {packed}/{total} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                            <svg className="w-full h-full block" preserveAspectRatio="none" aria-hidden="true">
                              <rect
                                x="0"
                                y="0"
                                height="100%"
                                width={`${pct}%`}
                                rx="4"
                                className="fill-primary"
                              />
                            </svg>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          </div>
        )}

        {/* BUCKET LIST TAB */}
        {activeTab === 'bucket-list' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Personal Bucket List
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Save destinations for future trips, reorder priorities, and track planned or
                  completed adventures.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBucket((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {showAddBucket ? 'close' : 'add'}
                </span>
                <span>{showAddBucket ? 'Close Form' : 'Add to Bucket List'}</span>
              </button>
            </div>

            {showAddBucket && (
              <form
                onSubmit={handleBucketSubmit}
                className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md"
              >
                <div className="md:col-span-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBucketSource('catalog')}
                    className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                      bucketSource === 'catalog'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                    }`}
                  >
                    Choose TrailRail Destination
                  </button>
                  <button
                    type="button"
                    onClick={() => setBucketSource('custom')}
                    className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                      bucketSource === 'custom'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                    }`}
                  >
                    Add Custom Trek / Route
                  </button>
                </div>

                {bucketSource === 'catalog' ? (
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">Destination</span>
                    <select
                      value={bucketDestId}
                      onChange={(e) => setBucketDestId(e.target.value as DestinationId)}
                      className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                    >
                      {DESTINATIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.state} • {d.difficulty})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">
                        Destination or Route Name *
                      </span>
                      <input
                        type="text"
                        required
                        value={bucketName}
                        onChange={(e) => setBucketName(e.target.value)}
                        placeholder="e.g. Markha Valley Trek"
                        className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">Location</span>
                      <input
                        type="text"
                        value={bucketLocation}
                        onChange={(e) => setBucketLocation(e.target.value)}
                        placeholder="e.g. Ladakh, India"
                        className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">Difficulty</span>
                      <select
                        value={bucketDifficulty}
                        onChange={(e) => setBucketDifficulty(e.target.value as DifficultyLevel)}
                        className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                      >
                        <option value="Easy">Easy</option>
                        <option value="Moderate">Moderate</option>
                        <option value="Challenging">Challenging</option>
                      </select>
                    </label>
                  </>
                )}

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">Type</span>
                  <select
                    value={bucketCategory}
                    onChange={(e) => setBucketCategory(e.target.value as BucketCategory)}
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  >
                    <option value="Trek">Trek</option>
                    <option value="Destination">Destination</option>
                    <option value="Hiking Route">Hiking Route</option>
                    <option value="Weekend Camp">Weekend Camp</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">Status</span>
                  <select
                    value={bucketStatus}
                    onChange={(e) => setBucketStatus(e.target.value as BucketStatus)}
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  >
                    <option value="saved">Saved for Future</option>
                    <option value="planned">Planned</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Target / Completed Date
                  </span>
                  <input
                    type="text"
                    value={bucketTargetDate}
                    onChange={(e) => setBucketTargetDate(e.target.value)}
                    placeholder="e.g. Oct 2026"
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  />
                </label>

                <label className="md:col-span-2 flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Personal Notes (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={200}
                    value={bucketNotes}
                    onChange={(e) => setBucketNotes(e.target.value)}
                    placeholder="Permits to remember, buddies to invite, sunrise viewpoints..."
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  />
                </label>

                <div className="md:col-span-2 flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setShowAddBucket(false)}
                    className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-label-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-lg cursor-pointer"
                  >
                    Save to Bucket List
                  </button>
                </div>
              </form>
            )}

            {/* Filter & Search */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filter bucket list by status">
                {(['all', 'saved', 'planned', 'completed'] as const).map((status) => {
                  const active = bucketFilter === status;
                  const count = status === 'all' ? bucketCounts.total : bucketCounts[status];
                  return (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setBucketFilter(status)}
                      className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                        active
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                      }`}
                    >
                      {status === 'all' ? 'All' : STATUS_LABELS[status]} ({count})
                    </button>
                  );
                })}
              </div>
              <input
                type="search"
                value={bucketSearch}
                onChange={(e) => setBucketSearch(e.target.value)}
                placeholder="Search saved destinations..."
                aria-label="Search bucket list"
                className="w-full sm:w-64 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary"
              />
            </div>

            {filteredBucket.length === 0 ? (
              <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-3xl text-on-surface-variant" aria-hidden="true">
                  bookmark_border
                </span>
                <p className="font-body text-title-md text-on-surface">
                  No destinations match this view
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Add a trek above or bookmark any trail card from the Explore page.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-gutter-md">
                {filteredBucket.map((item, idx) => {
                  const isEditing = editingBucketId === item.id;
                  const isUnfiltered = bucketFilter === 'all' && !bucketSearch.trim();
                  return (
                    <li
                      key={item.id}
                      className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden grid grid-cols-1 md:grid-cols-12"
                    >
                      <div className="md:col-span-3 h-40 md:h-auto bg-surface-container">
                        <TrailImage
                          src={item.image ?? IMAGES.campsite}
                          alt={item.name}
                          fallbackLabel={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="md:col-span-9 p-gutter-md md:p-gutter-lg flex flex-col justify-between gap-gutter-sm">
                        <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-label-sm text-on-surface-variant">
                              <span>{item.category}</span>
                              <span>•</span>
                              <span>{item.difficulty}</span>
                              <span>•</span>
                              <span>{item.location}</span>
                            </div>
                            <h3 className="font-headline text-headline-sm text-on-surface mt-0.5">
                              {item.name}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Status for ${item.name}`}
                              value={item.status}
                              onChange={(e) =>
                                onUpdateBucketItem(item.id, {
                                  status: e.target.value as BucketStatus,
                                })
                              }
                              className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-label-sm py-1.5 px-2.5 cursor-pointer"
                            >
                              <option value="saved">Saved for Future</option>
                              <option value="planned">Planned</option>
                              <option value="completed">Completed</option>
                            </select>

                            {isUnfiltered && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => onMoveBucketItem(item.id, 'up')}
                                  aria-label={`Move ${item.name} up`}
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface disabled:opacity-35 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                                    arrow_upward
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === filteredBucket.length - 1}
                                  onClick={() => onMoveBucketItem(item.id, 'down')}
                                  aria-label={`Move ${item.name} down`}
                                  className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface disabled:opacity-35 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                                    arrow_downward
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm pt-1">
                            <input
                              type="text"
                              value={editBucketDate}
                              onChange={(e) => setEditBucketDate(e.target.value)}
                              placeholder="Target date"
                              className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                            />
                            <input
                              type="text"
                              value={editBucketNotes}
                              onChange={(e) => setEditBucketNotes(e.target.value)}
                              placeholder="Trip notes"
                              className="sm:col-span-2 rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                            />
                            <div className="sm:col-span-3 flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingBucketId(null)}
                                className="px-3 py-1 rounded-md border border-outline-variant text-label-sm text-on-surface cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateBucketItem(item.id, {
                                    targetDate: editBucketDate.trim(),
                                    notes: editBucketNotes.trim(),
                                  });
                                  setEditingBucketId(null);
                                }}
                                className="px-3 py-1 rounded-md bg-primary text-on-primary text-label-sm cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1">
                            {item.targetDate && (
                              <span className="font-body text-label-sm text-primary">
                                {item.status === 'completed' ? 'Completed:' : 'Target:'}{' '}
                                {item.targetDate}
                              </span>
                            )}
                            {item.notes && (
                              <p className="font-body text-body-sm text-on-surface-variant">
                                {item.notes}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                          <div className="flex flex-wrap items-center gap-gutter-sm">
                            <button
                              type="button"
                              onClick={() =>
                                item.destId
                                  ? onOpenOrCreateDestChecklist(item.destId, item.name)
                                  : onOpenOrCreateNamedChecklist(item.name, item.targetDate)
                              }
                              className="inline-flex items-center gap-1 font-body text-label-sm text-primary hover:underline cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base" aria-hidden="true">
                                backpack
                              </span>
                              <span>Gear Checklist</span>
                            </button>
                            {item.destId && (
                              <button
                                type="button"
                                onClick={() => onSelectDestination(item.destId as DestinationId)}
                                className="inline-flex items-center gap-1 font-body text-label-sm text-on-surface-variant hover:text-primary cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-base" aria-hidden="true">
                                  map
                                </span>
                                <span>Trail Guide</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBucketId(item.id);
                                setEditBucketDate(item.targetDate);
                                setEditBucketNotes(item.notes);
                              }}
                              className="inline-flex items-center gap-1 font-body text-label-sm text-on-surface-variant hover:text-on-surface cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base" aria-hidden="true">
                                edit
                              </span>
                              <span>Edit Notes</span>
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveBucketItem(item.id)}
                            className="inline-flex items-center gap-1 font-body text-label-sm text-on-surface-variant hover:text-error cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              delete
                            </span>
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* TREK CHECKLISTS TAB */}
        {activeTab === 'checklists' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  My Trek Gear Checklists
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Keep a separate customised packing list for every hike or expedition.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewChecklist((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {showNewChecklist ? 'close' : 'add'}
                </span>
                <span>{showNewChecklist ? 'Close Form' : 'New Trek Checklist'}</span>
              </button>
            </div>

            {showNewChecklist && (
              <form
                onSubmit={handleCreateChecklistSubmit}
                className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md"
              >
                <div className="md:col-span-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setNewListMode('destination')}
                    className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                      newListMode === 'destination'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                    }`}
                  >
                    For a TrailRail Trek
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewListMode('custom')}
                    className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                      newListMode === 'custom'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                    }`}
                  >
                    Custom Trek / Hike
                  </button>
                </div>

                {newListMode === 'destination' ? (
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">Destination</span>
                    <select
                      value={newListDestId}
                      onChange={(e) => setNewListDestId(e.target.value as DestinationId)}
                      className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                    >
                      {DESTINATIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.state})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">Starter Template</span>
                    <select
                      value={newListTemplate}
                      onChange={(e) =>
                        setNewListTemplate(e.target.value as ChecklistTemplateKey | 'blank')
                      }
                      className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                    >
                      <option value="standard">Standard Himalayan Trek</option>
                      <option value="winter">Winter Snow Trek</option>
                      <option value="weekend">Weekend Ridge Camp</option>
                      <option value="blank">Start Blank (0 items)</option>
                    </select>
                  </label>
                )}

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Checklist Name {newListMode === 'custom' ? '*' : '(optional override)'}
                  </span>
                  <input
                    type="text"
                    required={newListMode === 'custom'}
                    value={newListTitle}
                    onChange={(e) => setNewListTitle(e.target.value)}
                    placeholder={
                      newListMode === 'destination'
                        ? 'e.g. Sandakphu Autumn 2026'
                        : 'e.g. Kuari Pass Winter Hike'
                    }
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  />
                </label>

                {newListMode === 'custom' && (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">Trip Date</span>
                      <input
                        type="text"
                        value={newListDate}
                        onChange={(e) => setNewListDate(e.target.value)}
                        placeholder="e.g. Dec 2026"
                        className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">Short Note</span>
                      <input
                        type="text"
                        value={newListNotes}
                        onChange={(e) => setNewListNotes(e.target.value)}
                        placeholder="e.g. 5 days, expect −4°C nights"
                        className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                      />
                    </label>
                  </>
                )}

                <div className="md:col-span-2 flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setShowNewChecklist(false)}
                    className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-label-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-md bg-secondary text-on-secondary font-body text-label-lg cursor-pointer"
                  >
                    Create &amp; Open
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {checklists.map((list) => {
                const total = list.items.length;
                const packed = list.items.filter((i) => i.packed).length;
                const remaining = total - packed;
                const pct = total === 0 ? 0 : Math.round((packed / total) * 100);
                const confirming = confirmDeleteListId === list.id;
                return (
                  <article
                    key={list.id}
                    className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-headline text-headline-sm text-on-surface">
                          {list.title}
                        </h3>
                        <span className="font-mono text-label-sm px-2 py-0.5 rounded-md bg-secondary-container text-on-secondary-container tabular-nums shrink-0">
                          {pct}%
                        </span>
                      </div>
                      {(list.targetDate || list.notes) && (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {[list.targetDate, list.notes].filter(Boolean).join(' • ')}
                        </p>
                      )}
                      <div className="w-full h-2.5 rounded-full bg-surface-container overflow-hidden mt-1">
                        <svg className="w-full h-full block" preserveAspectRatio="none" aria-hidden="true">
                          <rect
                            x="0"
                            y="0"
                            height="100%"
                            width={`${pct}%`}
                            rx="5"
                            className="fill-primary"
                          />
                        </svg>
                      </div>
                      <p className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                        {packed}/{total} packed • {remaining} remaining
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenChecklist(list.id)}
                          className="px-3.5 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-sm cursor-pointer"
                        >
                          Open Checklist
                        </button>
                        {onShareChecklist && (
                          <button
                            type="button"
                            onClick={() => onShareChecklist(list)}
                            aria-label={`Share ${list.title} checklist`}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:border-primary font-body text-label-sm cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base text-primary" aria-hidden="true">
                              share
                            </span>
                            <span>Share</span>
                          </button>
                        )}
                      </div>
                      {checklists.length > 1 &&
                        (confirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteChecklist(list.id);
                                setConfirmDeleteListId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-error text-on-error font-body text-label-sm cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteListId(null)}
                              className="px-2 py-1.5 rounded-md text-on-surface-variant font-body text-label-sm cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteListId(list.id)}
                            className="font-body text-label-sm text-on-surface-variant hover:text-error cursor-pointer"
                          >
                            Remove
                          </button>
                        ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* MY POSTS TAB */}
        {activeTab === 'my-posts' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">My Posts</h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Create, edit, and manage the trekking stories and photos you have shared with the
                  community.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPostComposer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {showPostComposer ? 'close' : 'add_photo_alternate'}
                </span>
                <span>{showPostComposer ? 'Close Composer' : 'Write New Post'}</span>
              </button>
            </div>

            {showPostComposer && (
              <form
                onSubmit={handleCreatePostSubmit}
                className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
              >
                <label className="sm:col-span-2 flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Post Headline (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={90}
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="e.g. Clear Kanchenjunga Sunrise on Day 3"
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">Destination</span>
                  <select
                    value={postDestId}
                    onChange={(e) => setPostDestId(e.target.value as DestinationId | 'custom')}
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  >
                    {DESTINATIONS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}, {d.state}
                      </option>
                    ))}
                    <option value="custom">Other / Custom Trail</option>
                  </select>
                </label>

                {postDestId === 'custom' && (
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">Trail Name *</span>
                    <input
                      type="text"
                      required
                      value={postCustomDest}
                      onChange={(e) => setPostCustomDest(e.target.value)}
                      placeholder="e.g. Tungnath-Chandrashila"
                      className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Travel Month &amp; Year *
                  </span>
                  <input
                    type="text"
                    required
                    value={postDate}
                    onChange={(e) => setPostDate(e.target.value)}
                    placeholder="e.g. Nov 2026"
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">Approx. Spend (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={postSpend}
                    onChange={(e) => setPostSpend(e.target.value)}
                    placeholder="6500"
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">Rating</span>
                  <select
                    value={postRating}
                    onChange={(e) => setPostRating(e.target.value)}
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  >
                    <option value="5.0">5.0 — Unforgettable</option>
                    <option value="4.5">4.5 — Great trail</option>
                    <option value="4.0">4.0 — Worth the climb</option>
                    <option value="3.5">3.5 — Good, with caveats</option>
                  </select>
                </label>

                <label className="sm:col-span-2 flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Your Experience &amp; Tips *
                  </span>
                  <textarea
                    rows={3}
                    required
                    value={postQuote}
                    onChange={(e) => setPostQuote(e.target.value)}
                    placeholder="Share route conditions, stay advice, packing wins, or favourite moments..."
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3"
                  />
                </label>

                <div className="sm:col-span-2 flex flex-col gap-2">
                  <span className="font-body text-label-lg text-on-surface">
                    Travel Photograph (optional)
                  </span>
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-sm cursor-pointer">
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        upload
                      </span>
                      <span>{postPhoto ? 'Replace Photo' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePostPhotoUpload}
                        className="sr-only"
                      />
                    </label>
                    {postPhoto && (
                      <button
                        type="button"
                        onClick={() => setPostPhoto(null)}
                        className="font-body text-label-sm text-on-surface-variant hover:text-error cursor-pointer"
                      >
                        Remove (use trail default)
                      </button>
                    )}
                  </div>
                  {postPhotoError && (
                    <span className="font-body text-body-sm text-error">{postPhotoError}</span>
                  )}
                  {postPhoto && (
                    <img
                      src={postPhoto}
                      alt="Uploaded trail preview"
                      className="mt-1 h-44 w-full sm:w-72 object-cover rounded-md border border-outline-variant"
                    />
                  )}
                </div>

                <div className="sm:col-span-2 flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setShowPostComposer(false)}
                    className="px-gutter-md py-2 rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-label-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
                  >
                    Publish Post
                  </button>
                </div>
              </form>
            )}

            {userPosts.length === 0 ? (
              <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-3xl text-on-surface-variant" aria-hidden="true">
                  edit_note
                </span>
                <p className="font-body text-title-md text-on-surface">
                  You haven&apos;t published any posts yet
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Click &ldquo;Write New Post&rdquo; above to share your trail photos and advice.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                {userPosts.map((post) => {
                  const isEditing = editingPostId === post.id;
                  const confirming = confirmDeletePostId === post.id;
                  return (
                    <article
                      key={post.id}
                      className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPhoto({
                              id: post.id,
                              image: post.image,
                              alt: `${post.dest} trail photo`,
                              handle: post.handle,
                              locationLabel: `${post.dest}, ${post.state}`,
                              communityDateLabel: post.date,
                              caption: post.quote,
                              communityCaption: post.quote,
                              featuredInCommunity: false,
                            })
                          }
                          className="w-full block overflow-hidden cursor-pointer"
                        >
                          <TrailImage
                            src={post.image}
                            alt={post.dest}
                            fallbackLabel={post.dest}
                            className="w-full h-52 object-cover"
                          />
                        </button>

                        <div className="p-gutter-lg flex flex-col gap-gutter-sm">
                          <div className="flex items-center justify-between gap-2 text-label-sm text-on-surface-variant">
                            <span>
                              {post.dest} • {post.date}
                            </span>
                            <span className="font-mono tabular-nums">₹{post.spend}</span>
                          </div>

                          {isEditing ? (
                            <div className="flex flex-col gap-2">
                              <input
                                type="text"
                                value={editPostTitle}
                                onChange={(e) => setEditPostTitle(e.target.value)}
                                placeholder="Headline (optional)"
                                className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={editPostDate}
                                  onChange={(e) => setEditPostDate(e.target.value)}
                                  placeholder="Month Year"
                                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  value={editPostSpend}
                                  onChange={(e) => setEditPostSpend(e.target.value)}
                                  placeholder="Spend ₹"
                                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                                />
                              </div>
                              <textarea
                                rows={3}
                                value={editPostQuote}
                                onChange={(e) => setEditPostQuote(e.target.value)}
                                className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingPostId(null)}
                                  className="px-3 py-1 rounded-md border border-outline-variant text-label-sm text-on-surface cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEditPost(post.id)}
                                  className="px-3 py-1 rounded-md bg-primary text-on-primary text-label-sm cursor-pointer"
                                >
                                  Save Changes
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {post.title && (
                                <h3 className="font-headline text-title-md text-on-surface">
                                  {post.title}
                                </h3>
                              )}
                              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                                {post.quote}
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      <footer className="px-gutter-lg py-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2 text-label-sm">
                        <div className="flex items-center gap-3 text-on-surface-variant tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              favorite
                            </span>
                            {post.likesCount ?? post.likes?.length ?? 0}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              chat_bubble
                            </span>
                            {post.commentsCount ?? post.comments?.length ?? 0}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onNavigate('community', 'stories-feed')}
                            className="text-primary hover:underline cursor-pointer"
                          >
                            Community
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditPost(post)}
                            className="text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            Edit
                          </button>
                          {confirming ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteStory(post.id);
                                  setConfirmDeletePostId(null);
                                }}
                                className="px-2 py-0.5 rounded bg-error text-on-error cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePostId(null)}
                                className="text-on-surface-variant cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePostId(post.id)}
                              className="text-on-surface-variant hover:text-error cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS / PROFILE SHORTCUT TAB */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl">
            <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Profile &amp; Privacy
              </h2>
              <div className="flex items-center gap-gutter-md">
                <UserAvatar src={user.avatar} name={user.displayName} size="lg" />
                <div>
                  <p className="font-headline text-title-md text-on-surface">{user.displayName}</p>
                  <p className="font-body text-body-sm text-on-surface-variant">{user.handle}</p>
                  {user.tagline && (
                    <p className="font-body text-body-sm text-on-surface mt-1">{user.tagline}</p>
                  )}
                  {formattedLocation && (
                    <p className="font-body text-label-sm text-on-surface-variant mt-0.5">
                      {formattedLocation}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-3">
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <span>
                    <span className="font-body text-label-lg text-on-surface block">
                      Public Profile
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Let other members open your profile and read your posts.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={user.privacy.showProfilePublicly}
                    onChange={(e) => onTogglePrivacy('showProfilePublicly', e.target.checked)}
                    className="mt-1 w-5 h-5 accent-primary cursor-pointer"
                  />
                </label>
                <label className="flex items-start justify-between gap-3 pt-2 border-t border-outline-variant cursor-pointer">
                  <span>
                    <span className="font-body text-label-lg text-on-surface block">
                      Show Location
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Display city, state, and country publicly on your profile.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={user.privacy.showLocation}
                    onChange={(e) => onTogglePrivacy('showLocation', e.target.checked)}
                    className="mt-1 w-5 h-5 accent-primary cursor-pointer"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={onOpenOwnProfile}
                className="self-start inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  edit
                </span>
                <span>Edit Photo, Name, Tagline &amp; Location</span>
              </button>
            </section>

            <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Appearance &amp; Theme
                </h2>
                <div className="inline-flex rounded-md bg-surface-container-low border border-outline-variant p-1">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('light')}
                    className={`px-3 py-1 rounded-sm font-body text-label-sm cursor-pointer ${
                      themeMode === 'light'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('dark')}
                    className={`px-3 py-1 rounded-sm font-body text-label-sm cursor-pointer ${
                      themeMode === 'dark'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Dark
                  </button>
                </div>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Choose your preferred forest-green and earthy brown palette. Saved automatically in
                your browser.
              </p>
              <div className="flex flex-col gap-gutter-sm">
                {ACCENT_PRESETS.map((preset) => {
                  const selected = preset.id === accentPreset;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChangeAccent(preset.id)}
                      className={`text-left rounded-md p-3 border transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary bg-surface-container-low'
                          : 'border-outline-variant bg-surface hover:bg-surface-container-low/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-label-lg text-on-surface">
                          {preset.label}
                        </span>
                        {selected && (
                          <span className="material-symbols-outlined text-primary text-lg" aria-hidden="true">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'admin-console' && isAdmin && (
          <AdminDashboardPanel
            onUnreadCountChange={onAdminUnreadCountChange}
            onSelectDestination={onSelectDestination}
          />
        )}

        {activeTab === 'map-manager' && isAdmin && (
          <AdminTrailMapsPanel
            adminUid={user.id}
            cloudOverrides={cloudTrailMaps}
            onMapsChanged={(rows) => onTrailMapsChanged?.(rows)}
            onPreviewRoute={(destId) => onPreviewTrailMap?.(destId)}
          />
        )}
      </div>
    </main>
  );
}
