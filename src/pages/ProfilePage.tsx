import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  ACCENT_PRESETS,
  formatLocation,
  type AccentPreset,
  type DashboardTab,
  type ThemeMode,
  type UserProfile,
} from '../data/accountStore';
import type { CommunityStory, DestinationId, GalleryPhoto, RouteName } from '../data/trailData';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { UserAvatar } from '../components/UserAvatar';
import { TrailImage } from '../components/TrailImage';

interface ProfilePageProps {
  profile: UserProfile | null;
  isOwnProfile: boolean;
  posts: CommunityStory[];
  completedCount: number;
  savedCount: number;
  checklistCount: number;
  themeMode: ThemeMode;
  accentPreset: AccentPreset;
  onChangeTheme: (mode: ThemeMode) => void;
  onChangeAccent: (accent: AccentPreset) => void;
  onUpdateProfile: (updates: {
    displayName: string;
    handle: string;
    tagline: string;
    city: string;
    state: string;
    country: string;
    avatar?: string;
    showProfilePublicly: boolean;
    showLocation: boolean;
  }) => Promise<string | null> | string | null;
  onOpenDashboard: (tab?: DashboardTab) => void;
  onSelectDestination: (id: DestinationId) => void;
  onOpenPhoto: (photo: GalleryPhoto) => void;
  onNavigate: (route: RouteName) => void;
}

export function ProfilePage({
  profile,
  isOwnProfile,
  posts,
  completedCount,
  savedCount,
  checklistCount,
  themeMode,
  accentPreset,
  onChangeTheme,
  onChangeAccent,
  onUpdateProfile,
  onOpenDashboard,
  onSelectDestination,
  onOpenPhoto,
  onNavigate,
}: ProfilePageProps) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [tagline, setTagline] = useState(profile?.tagline ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [stateName, setStateName] = useState(profile?.state ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');
  const [avatar, setAvatar] = useState<string | undefined>(profile?.avatar);
  const [showProfilePublicly, setShowProfilePublicly] = useState(
    profile?.privacy.showProfilePublicly ?? true,
  );
  const [showLocation, setShowLocation] = useState(profile?.privacy.showLocation ?? true);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setTagline(profile.tagline);
    setCity(profile.city);
    setStateName(profile.state);
    setCountry(profile.country);
    setAvatar(profile.avatar);
    setShowProfilePublicly(profile.privacy.showProfilePublicly);
    setShowLocation(profile.privacy.showLocation);
  }, [profile]);

  if (!profile) {
    return (
      <main className="flex-1 max-w-3xl mx-auto px-gutter-md py-section text-center flex flex-col items-center gap-gutter-md">
        <span className="material-symbols-outlined text-4xl text-on-surface-variant" aria-hidden="true">
          person_off
        </span>
        <h1 className="font-headline text-headline-md text-on-surface">Profile Not Found</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          This explorer profile isn&apos;t available in this browser, or you haven&apos;t signed in
          yet.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary font-body text-label-lg cursor-pointer"
          >
            Log In / Sign Up
          </button>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="px-gutter-lg py-2.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-label-lg cursor-pointer"
          >
            Back to Community
          </button>
        </div>
      </main>
    );
  }

  const isPrivateToViewer = !isOwnProfile && !profile.privacy.showProfilePublicly;
  const formattedLocation = formatLocation(profile);
  const shouldShowLocation = Boolean(formattedLocation) && (profile.privacy.showLocation || isOwnProfile);

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const resized = await resizeImageToDataUrl(file, 260, 0.72, 72000);
      setAvatar(resized);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to upload photo.');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const err = await onUpdateProfile({
      displayName,
      handle,
      tagline,
      city,
      state: stateName,
      country,
      avatar,
      showProfilePublicly,
      showLocation,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setSavedNotice(true);
    setEditing(false);
  };

  if (isPrivateToViewer) {
    return (
      <main className="flex-1 max-w-3xl mx-auto px-gutter-md py-section">
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <UserAvatar name={profile.displayName} size="lg" />
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              {profile.displayName}
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">{profile.handle}</p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-surface-container text-on-surface font-body text-body-sm">
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              lock
            </span>
            <span>This explorer has set their profile to private.</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary font-body text-label-lg cursor-pointer"
          >
            Back to Community
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1">
      {/* Profile Hero Header */}
      <section className="bg-surface-container-low border-b border-outline-variant py-gutter-xl">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-lg">
            <UserAvatar src={profile.avatar} name={profile.displayName} size="xl" />
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                  {profile.displayName}
                </h1>
                {isOwnProfile && !profile.privacy.showProfilePublicly && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-surface-container text-on-surface font-body text-label-sm">
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      lock
                    </span>
                    Private
                  </span>
                )}
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                {profile.handle} • Joined {profile.joinedAt}
              </p>
              {profile.tagline && (
                <p className="font-body text-body-lg text-on-surface max-w-xl text-pretty mt-1">
                  {profile.tagline}
                </p>
              )}
              {shouldShowLocation && (
                <p className="font-body text-body-sm text-on-surface-variant inline-flex items-center gap-1.5 mt-0.5">
                  <span className="material-symbols-outlined text-base text-primary" aria-hidden="true">
                    location_on
                  </span>
                  <span>{formattedLocation}</span>
                  {isOwnProfile && !profile.privacy.showLocation && (
                    <span className="ml-1 text-label-sm text-on-surface-variant/80">
                      (Hidden from others)
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>

          {isOwnProfile ? (
            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSavedNotice(false);
                  setEditing((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {editing ? 'close' : 'edit'}
                </span>
                <span>{editing ? 'Cancel Edit' : 'Edit Profile'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDashboard('overview')}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container transition-colors font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  space_dashboard
                </span>
                <span>Dashboard</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="self-start md:self-center inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container font-body text-label-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to Community</span>
            </button>
          )}
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-section flex flex-col gap-gutter-xl">
        {savedNotice && (
          <div
            role="status"
            className="rounded-md bg-surface-container-low border border-primary/40 px-gutter-md py-3 flex items-center justify-between gap-2"
          >
            <span className="font-body text-body-sm text-primary inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                check_circle
              </span>
              Your profile changes have been saved.
            </span>
            <button
              type="button"
              onClick={() => setSavedNotice(false)}
              className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              aria-label="Dismiss message"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {/* Quick stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md">
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md">
            <span className="font-body text-label-sm text-on-surface-variant">Published Posts</span>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-1">
              {posts.length}
            </p>
          </div>
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md">
            <span className="font-body text-label-sm text-on-surface-variant">
              Treks Completed
            </span>
            <p className="font-headline text-headline-md text-primary tabular-nums mt-1">
              {completedCount}
            </p>
          </div>
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md">
            <span className="font-body text-label-sm text-on-surface-variant">
              Bucket List Saved
            </span>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-1">
              {savedCount}
            </p>
          </div>
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-md">
            <span className="font-body text-label-sm text-on-surface-variant">
              Gear Checklists
            </span>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-1">
              {checklistCount}
            </p>
          </div>
        </div>

        {/* Edit Profile Form */}
        {isOwnProfile && editing && (
          <form
            onSubmit={handleSave}
            className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg"
          >
            <h2 className="font-headline text-headline-md text-on-surface">Edit Your Profile</h2>

            {formError && (
              <p className="rounded-md border border-error/50 bg-error/10 text-error px-3 py-2 font-body text-body-sm">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-gutter-md pb-gutter-md border-b border-outline-variant">
              <UserAvatar src={avatar} name={displayName || profile.displayName} size="lg" />
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-lg cursor-pointer">
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      upload
                    </span>
                    <span>{avatar ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarChange}
                      className="sr-only"
                    />
                  </label>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar(undefined)}
                      className="px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-error font-body text-label-sm cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">
                  JPG, PNG, or WebP. Resized automatically for fast loading.
                </span>
                {photoError && (
                  <span className="font-body text-body-sm text-error">{photoError}</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-lg text-on-surface">Display Name</span>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-lg text-on-surface">Handle</span>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-body text-label-lg text-on-surface">
                  Tagline / Short Introduction
                </span>
                <textarea
                  rows={2}
                  maxLength={180}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Mountains are calling, and I must go."
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-lg text-on-surface">City</span>
                <input
                  type="text"
                  maxLength={40}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Darjeeling"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-lg text-on-surface">State / Region</span>
                <input
                  type="text"
                  maxLength={40}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="West Bengal"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-body text-label-lg text-on-surface">Country</span>
                <input
                  type="text"
                  maxLength={40}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="India"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>
            </div>

            {/* Privacy Controls */}
            <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h3 className="font-body text-title-md text-on-surface">Privacy &amp; Visibility</h3>
              <label className="flex items-start justify-between gap-gutter-md cursor-pointer">
                <span>
                  <span className="font-body text-label-lg text-on-surface block">
                    Public profile visibility
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Allow other explorers in the community to view your profile details and posts.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={showProfilePublicly}
                  onChange={(e) => setShowProfilePublicly(e.target.checked)}
                  className="mt-1 w-5 h-5 accent-primary cursor-pointer shrink-0"
                />
              </label>
              <label className="flex items-start justify-between gap-gutter-md pt-2 border-t border-outline-variant cursor-pointer">
                <span>
                  <span className="font-body text-label-lg text-on-surface block">
                    Display my location
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Show your city, state, and country on your public profile card.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={showLocation}
                  onChange={(e) => setShowLocation(e.target.checked)}
                  className="mt-1 w-5 h-5 accent-primary cursor-pointer shrink-0"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-gutter-md py-2.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-label-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                Save Profile
              </button>
            </div>
          </form>
        )}

        {/* Appearance Customisation (Own Profile) */}
        {isOwnProfile && (
          <section className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Theme &amp; Colour Customisation
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Saved automatically for your next visit.
                </p>
              </div>
              <div className="inline-flex rounded-md bg-surface-container-low border border-outline-variant p-1">
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-body text-label-sm cursor-pointer ${
                    themeMode === 'light'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    light_mode
                  </span>
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-body text-label-sm cursor-pointer ${
                    themeMode === 'dark'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    dark_mode
                  </span>
                  Dark
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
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
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-body text-label-lg text-on-surface">
                        {preset.label}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            className={`w-3.5 h-3.5 rounded-full border border-outline-variant ${
                              hex === '#244B36'
                                ? 'bg-[#244B36]'
                                : hex === '#B68A5C'
                                  ? 'bg-[#B68A5C]'
                                  : hex === '#4E3624'
                                    ? 'bg-[#4E3624]'
                                    : hex === '#214635'
                                      ? 'bg-[#214635]'
                                      : hex === '#C48A53'
                                        ? 'bg-[#C48A53]'
                                        : hex === '#613B20'
                                          ? 'bg-[#613B20]'
                                          : hex === '#1B3B2B'
                                            ? 'bg-[#1B3B2B]'
                                            : hex === '#9C7A54'
                                              ? 'bg-[#9C7A54]'
                                              : 'bg-[#3F2C1B]'
                            }`}
                          />
                        ))}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Published Posts */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">
              {isOwnProfile ? 'Your Published Posts' : `Posts by ${profile.displayName}`}
            </h2>
            {isOwnProfile && (
              <button
                type="button"
                onClick={() => onOpenDashboard('my-posts')}
                className="font-body text-label-lg text-primary hover:underline cursor-pointer"
              >
                Manage in My Posts
              </button>
            )}
          </div>

          {posts.length === 0 ? (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-3xl text-on-surface-variant" aria-hidden="true">
                photo_library
              </span>
              <p className="font-body text-title-md text-on-surface">No published posts yet</p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {isOwnProfile
                  ? 'Share your first Himalayan trek experience and travel photos with the community.'
                  : 'This explorer has not shared any trail stories yet.'}
              </p>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="mt-2 px-gutter-md py-2 rounded-md bg-primary text-on-primary font-body text-label-lg cursor-pointer"
                >
                  Write a Post
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {posts.map((post) => (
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
                          alt: `${post.dest} shared by ${post.handle}`,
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
                        alt={`${post.dest} trail photo`}
                        fallbackLabel={post.dest}
                        className="w-full h-48 object-cover hover:scale-[1.02] transition-transform duration-card-hover"
                      />
                    </button>
                    <div className="p-gutter-md flex flex-col gap-1.5">
                      <span className="font-body text-label-sm text-on-surface-variant">
                        {post.dest} • {post.date}
                      </span>
                      {post.title && (
                        <h3 className="font-headline text-title-md text-on-surface">
                          {post.title}
                        </h3>
                      )}
                      <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                        {post.quote}
                      </p>
                    </div>
                  </div>
                  <footer className="px-gutter-md py-3 border-t border-outline-variant flex items-center justify-between text-label-sm text-on-surface-variant">
                    <div className="flex items-center gap-3 tabular-nums">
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
                    <button
                      type="button"
                      onClick={() => onSelectDestination(post.destId)}
                      className="text-primary font-medium hover:underline cursor-pointer"
                    >
                      View Trail
                    </button>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
