import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import type { DashboardTab, UserProfile } from '../data/accountStore';
import {
  DESTINATIONS,
  DESTINATIONS_BY_ID,
  GALLERY_PHOTOS,
  INDIAN_STATES,
  type CommunityStory,
  type Destination,
  type DestinationId,
  type GalleryPhoto,
  type RouteName,
} from '../data/trailData';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { TrailImage } from '../components/TrailImage';
import { UserAvatar } from '../components/UserAvatar';

interface CommunityStoriesPageProps {
  currentUser: UserProfile | null;
  usersById: Record<string, UserProfile>;
  stories: CommunityStory[];
  onAddStory: (story: CommunityStory) => void;
  onDeleteStory: (storyId: string) => void;
  onToggleLike: (storyId: string) => void;
  onExpandComments: (storyId: string) => void;
  onAddComment: (storyId: string, text: string) => void;
  onDeleteComment: (storyId: string, commentId: string) => void;
  onSelectDestination: (id: DestinationId) => void;
  onViewProfile: (userId: string) => void;
  onOpenDashboard: (tab: DashboardTab) => void;
  onOpenPhoto: (photo: GalleryPhoto) => void;
  onRequireAuth: (message: string) => void;
  onNavigate: (route: RouteName) => void;
}

export function CommunityStoriesPage({
  currentUser,
  usersById,
  stories,
  onAddStory,
  onDeleteStory,
  onToggleLike,
  onExpandComments,
  onAddComment,
  onDeleteComment,
  onSelectDestination,
  onViewProfile,
  onOpenDashboard,
  onOpenPhoto,
  onRequireAuth,
}: CommunityStoriesPageProps) {
  const [activeState, setActiveState] = useState<'All' | Destination['state']>('All');
  const [destId, setDestId] = useState<DestinationId | 'custom'>('sandakphu');
  const [customDest, setCustomDest] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [spend, setSpend] = useState('');
  const [rating, setRating] = useState('5.0');
  const [quote, setQuote] = useState('');
  const [uploadedPhoto, setUploadedPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredStories = useMemo(
    () => (activeState === 'All' ? stories : stories.filter((st) => st.state === activeState)),
    [stories, activeState],
  );

  const communityPhotos = useMemo(
    () => GALLERY_PHOTOS.filter((photo) => photo.featuredInCommunity),
    [],
  );

  const scrollToShareForm = () => {
    const el = document.getElementById('share-form');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const resized = await resizeImageToDataUrl(file, 820, 0.72, 225000);
      setUploadedPhoto(resized);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Log in or create an account to publish a travel post.');
      return;
    }
    const trimmedDate = date.trim();
    const trimmedQuote = quote.trim();
    if (!trimmedDate || !trimmedQuote) return;

    const isCustom = destId === 'custom';
    const destination = isCustom
      ? DESTINATIONS_BY_ID.sandakphu
      : (DESTINATIONS_BY_ID[destId] ?? DESTINATIONS_BY_ID.sandakphu);
    const formattedSpend = Math.max(0, Number(spend) || 0).toLocaleString('en-IN');

    const newStory: CommunityStory = {
      id: `post-${Date.now()}`,
      authorId: currentUser.id,
      authorName: currentUser.displayName,
      authorAvatar: currentUser.avatar,
      handle: currentUser.handle,
      title: title.trim() || undefined,
      destId: destination.id,
      dest: isCustom ? customDest.trim() || 'Custom Trail' : destination.name,
      state: isCustom ? 'Other' : destination.state,
      date: trimmedDate,
      spend: formattedSpend,
      rating,
      image: uploadedPhoto || destination.image,
      quote: trimmedQuote,
      likes: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    onAddStory(newStory);
    setActiveState('All');
    setTitle('');
    setCustomDest('');
    setDate('');
    setSpend('');
    setRating('5.0');
    setQuote('');
    setUploadedPhoto(null);
    setSubmittedNotice(true);

    const feedEl = document.getElementById('stories-feed');
    if (feedEl) {
      feedEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const toggleComments = (storyId: string) => {
    setExpandedComments((prev) => {
      const next = !prev[storyId];
      if (next) onExpandComments(storyId);
      return { ...prev, [storyId]: next };
    });
  };

  const handleCommentSubmit = (e: FormEvent, storyId: string) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Log in or create an account to comment on community posts.');
      return;
    }
    const text = (commentDrafts[storyId] ?? '').trim();
    if (!text) return;
    onAddComment(storyId, text);
    setCommentDrafts((prev) => ({ ...prev, [storyId]: '' }));
    setExpandedComments((prev) => ({ ...prev, [storyId]: true }));
  };

  return (
    <main id="community-hub" className="flex-1">
      {/* Page Header */}
      <section className="bg-surface-container-low border-b border-outline-variant py-gutter-xl">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <span className="font-body text-label-sm text-primary uppercase tracking-wider">
              TrailRail Community
            </span>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Real Journeys. Real Experiences.
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Share your trekking stories and photos, ask fellow hikers questions in the comments,
              and discover what first-timers packed and spent on Indian trails.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {currentUser && (
              <button
                type="button"
                onClick={() => onOpenDashboard('my-posts')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-primary font-body text-label-lg whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  article
                </span>
                <span>My Posts</span>
              </button>
            )}
            <button
              type="button"
              onClick={scrollToShareForm}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                rate_review
              </span>
              <span>Share Your Experience</span>
            </button>
          </div>
        </div>
      </section>

      {/* Stories Feed + Filter */}
      <section
        id="stories-feed"
        className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section"
      >
        {submittedNotice && (
          <div
            role="status"
            className="mb-gutter-lg rounded-md bg-surface-container-low border border-primary/40 px-gutter-md py-3 flex flex-wrap items-center justify-between gap-gutter-sm"
          >
            <p className="font-body text-body-sm text-primary flex items-center gap-2">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                check_circle
              </span>
              <span>
                Your post is now live in the community feed and listed under your dashboard&apos;s
                My Posts section.
              </span>
            </p>
            <button
              type="button"
              onClick={() => setSubmittedNotice(false)}
              aria-label="Dismiss notification"
              className="text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-gutter-md mb-gutter-xl">
          <div
            className="flex flex-wrap items-center gap-gutter-xs"
            role="group"
            aria-label="Filter stories by state"
          >
            {INDIAN_STATES.map((state) => {
              const selected = state === activeState;
              return (
                <button
                  key={state}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveState(state)}
                  className={`px-3 py-1.5 rounded-md font-body text-label-sm border transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                  }`}
                >
                  {state}
                </button>
              );
            })}
          </div>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Showing {filteredStories.length} {filteredStories.length === 1 ? 'post' : 'posts'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-start">
          {filteredStories.map((st) => {
            const liveAuthor = st.authorId ? usersById[st.authorId] : undefined;
            const authorLabel = liveAuthor?.displayName ?? st.authorName ?? st.handle;
            const authorHandle = liveAuthor?.handle ?? st.handle;
            const authorAvatar = liveAuthor?.avatar ?? st.authorAvatar;
            const isOwner = Boolean(currentUser && st.authorId === currentUser.id);
            const likes = st.likes ?? [];
            const hasLiked =
              st.likedByMe !== undefined
                ? st.likedByMe
                : Boolean(currentUser && likes.includes(currentUser.id));
            const likeCount = st.likesCount ?? likes.length;
            const comments = st.comments ?? [];
            const commentCount = st.commentsCount ?? comments.length;
            const commentsOpen = Boolean(expandedComments[st.id]);

            return (
              <article
                key={st.id}
                className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPhoto({
                        id: st.id,
                        image: st.image,
                        alt: `${st.dest} trail photo by ${authorLabel}`,
                        handle: authorHandle,
                        locationLabel: `${st.dest}${st.state !== 'Other' ? `, ${st.state}` : ''}`,
                        communityDateLabel: st.date,
                        caption: st.quote,
                        communityCaption: st.quote,
                        featuredInCommunity: false,
                      })
                    }
                    className="w-full block overflow-hidden cursor-pointer"
                  >
                    <TrailImage
                      src={st.image}
                      alt={`${st.dest} trail photo`}
                      fallbackLabel={st.dest}
                      className="w-full h-52 object-cover hover:scale-[1.02] transition-transform duration-card-hover"
                    />
                  </button>

                  <div className="p-gutter-lg flex flex-col gap-gutter-sm">
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar src={authorAvatar} name={authorLabel} size="sm" />
                        <div className="min-w-0">
                          {st.authorId ? (
                            <button
                              type="button"
                              onClick={() => onViewProfile(st.authorId as string)}
                              className="font-body text-title-md text-on-surface hover:text-primary hover:underline truncate block text-left cursor-pointer"
                            >
                              {authorLabel}
                            </button>
                          ) : (
                            <h3 className="font-body text-title-md text-on-surface truncate">
                              {authorLabel}
                            </h3>
                          )}
                          <p className="font-body text-label-sm text-on-surface-variant truncate">
                            {st.dest}
                            {st.state !== 'Other' ? `, ${st.state}` : ''} • {st.date}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-label-sm text-primary shrink-0">
                        <span
                          className="material-symbols-outlined icon-filled text-base"
                          aria-hidden="true"
                        >
                          star
                        </span>
                        <span className="tabular-nums">{st.rating}</span>
                      </span>
                    </div>

                    {st.title && (
                      <h4 className="font-headline text-title-md text-on-surface">{st.title}</h4>
                    )}

                    <p className="font-body text-body-md text-on-surface-variant text-pretty">
                      {st.quote}
                    </p>
                  </div>
                </div>

                <div className="border-t border-outline-variant">
                  <footer className="px-gutter-lg py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          currentUser
                            ? onToggleLike(st.id)
                            : onRequireAuth('Log in to like community posts.')
                        }
                        aria-pressed={hasLiked}
                        className={`inline-flex items-center gap-1 font-mono text-label-sm transition-colors cursor-pointer tabular-nums ${
                          hasLiked
                            ? 'text-error font-medium'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-lg ${hasLiked ? 'icon-filled' : ''}`}
                          aria-hidden="true"
                        >
                          favorite
                        </span>
                        <span>{likeCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleComments(st.id)}
                        aria-expanded={commentsOpen}
                        className="inline-flex items-center gap-1 font-mono text-label-sm text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer tabular-nums"
                      >
                        <span className="material-symbols-outlined text-lg" aria-hidden="true">
                          chat_bubble_outline
                        </span>
                        <span>{commentCount}</span>
                      </button>

                      <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                        ₹{st.spend}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {isOwner &&
                        (confirmDeleteId === st.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteStory(st.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-error text-on-error text-label-sm cursor-pointer"
                          >
                            Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(st.id)}
                            aria-label="Delete your post"
                            className="text-on-surface-variant hover:text-error cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        ))}
                      {st.state !== 'Other' && (
                        <button
                          type="button"
                          onClick={() => onSelectDestination(st.destId)}
                          className="font-body text-label-sm text-primary font-medium hover:underline cursor-pointer whitespace-nowrap"
                        >
                          View Trail
                        </button>
                      )}
                    </div>
                  </footer>

                  {commentsOpen && (
                    <div className="px-gutter-lg py-gutter-md bg-surface-container-low/70 border-t border-outline-variant flex flex-col gap-gutter-sm">
                      {comments.length === 0 ? (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          No comments yet. Start the conversation below.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2.5">
                          {comments.map((c) => {
                            const cAuthor = usersById[c.authorId];
                            const cName = cAuthor?.displayName ?? c.authorName;
                            const cAvatar = cAuthor?.avatar ?? c.authorAvatar;
                            const canDeleteComment = Boolean(
                              currentUser && (currentUser.id === c.authorId || isOwner),
                            );
                            return (
                              <li key={c.id} className="flex items-start gap-2">
                                <UserAvatar src={cAvatar} name={cName} size="xs" className="mt-0.5" />
                                <div className="flex-1 min-w-0 rounded-md bg-surface-container-lowest border border-outline-variant/70 px-2.5 py-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onViewProfile(c.authorId)}
                                      className="font-body text-label-sm text-on-surface font-medium hover:text-primary hover:underline truncate cursor-pointer"
                                    >
                                      {cName}
                                    </button>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className="font-body text-[11px] text-on-surface-variant">
                                        {c.createdAt}
                                      </span>
                                      {canDeleteComment && (
                                        <button
                                          type="button"
                                          onClick={() => onDeleteComment(st.id, c.id)}
                                          aria-label="Delete comment"
                                          className="text-on-surface-variant hover:text-error cursor-pointer"
                                        >
                                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                            close
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5 break-words">
                                    {c.text}
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {currentUser ? (
                        <form
                          onSubmit={(e) => handleCommentSubmit(e, st.id)}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="text"
                            required
                            maxLength={300}
                            value={commentDrafts[st.id] ?? ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [st.id]: e.target.value }))
                            }
                            placeholder="Write a comment..."
                            aria-label={`Comment on ${st.dest} post`}
                            className="flex-1 min-w-0 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5 focus:outline-none focus:border-primary"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-md bg-primary text-on-primary font-body text-label-sm hover:bg-primary-container cursor-pointer shrink-0"
                          >
                            Post
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onRequireAuth('Log in or sign up to write a comment on this post.')
                          }
                          className="self-start font-body text-label-sm text-primary hover:underline cursor-pointer"
                        >
                          Log in to write a comment
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Share Experience Form */}
      <section
        id="share-form"
        className="bg-surface-container-low border-y border-outline-variant py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <div className="lg:col-span-5 flex flex-col gap-gutter-sm">
            <span className="font-body text-label-sm text-primary uppercase tracking-wider">
              Contribute to TrailRail
            </span>
            <h2 className="font-headline text-headline-md text-on-surface text-balance">
              Share Your Trek Story &amp; Photos
            </h2>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              Upload a favourite trail photograph and help fellow explorers with honest notes on
              weather, terrain, stays, and spending.
            </p>
            <div className="rounded-md bg-surface-container p-gutter-md mt-2">
              <p className="font-body text-body-sm text-on-surface">
                Published posts appear immediately in this feed and can be edited or removed anytime
                from your dashboard&apos;s <strong>My Posts</strong> tab.
              </p>
            </div>
          </div>

          {currentUser ? (
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
            >
              <div className="sm:col-span-2 flex items-center gap-2.5 pb-2 border-b border-outline-variant">
                <UserAvatar src={currentUser.avatar} name={currentUser.displayName} size="sm" />
                <div>
                  <p className="font-body text-label-lg text-on-surface leading-tight">
                    Posting as {currentUser.displayName}
                  </p>
                  <p className="font-body text-label-sm text-on-surface-variant">
                    {currentUser.handle}
                  </p>
                </div>
              </div>

              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">
                  Post Headline (optional)
                </span>
                <input
                  type="text"
                  maxLength={90}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Golden hour above the clouds at Phalut"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Destination</span>
                <select
                  value={destId}
                  onChange={(e) => setDestId(e.target.value as DestinationId | 'custom')}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                >
                  {DESTINATIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}, {d.state}
                    </option>
                  ))}
                  <option value="custom">Other / Custom Trail</option>
                </select>
              </label>

              {destId === 'custom' && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-lg text-on-surface">Trail Name *</span>
                  <input
                    type="text"
                    required
                    value={customDest}
                    onChange={(e) => setCustomDest(e.target.value)}
                    placeholder="e.g. Dayara Bugyal"
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                  />
                </label>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">
                  Travel month &amp; year *
                </span>
                <input
                  type="text"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  placeholder="Nov 2026"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Approx. spend (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={spend}
                  onChange={(e) => setSpend(e.target.value)}
                  placeholder="6500"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 tabular-nums focus:outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Rating</span>
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                >
                  <option value="5.0">5.0 — Unforgettable</option>
                  <option value="4.5">4.5 — Great trail</option>
                  <option value="4.0">4.0 — Worth the climb</option>
                  <option value="3.5">3.5 — Good, with caveats</option>
                </select>
              </label>

              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">
                  Your story &amp; tips *
                </span>
                <textarea
                  rows={3}
                  required
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="Share honest notes about weather, footwear, homestays, or budgeting..."
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                />
              </label>

              <div className="sm:col-span-2 flex flex-col gap-2">
                <span className="font-body text-label-lg text-on-surface">
                  Upload travel photograph
                </span>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-sm cursor-pointer">
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      add_a_photo
                    </span>
                    <span>{uploadedPhoto ? 'Change Photo' : 'Choose Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="sr-only"
                    />
                  </label>
                  {uploadedPhoto ? (
                    <button
                      type="button"
                      onClick={() => setUploadedPhoto(null)}
                      className="font-body text-label-sm text-on-surface-variant hover:text-error cursor-pointer"
                    >
                      Remove photo
                    </button>
                  ) : (
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Optional — defaults to the destination photo if left empty.
                    </span>
                  )}
                </div>
                {photoError && (
                  <span className="font-body text-body-sm text-error">{photoError}</span>
                )}
                {uploadedPhoto && (
                  <img
                    src={uploadedPhoto}
                    alt="Preview of your uploaded trail photo"
                    className="mt-1 h-44 w-full sm:w-72 object-cover rounded-md border border-outline-variant"
                  />
                )}
              </div>

              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    publish
                  </span>
                  <span>Publish Post</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="lg:col-span-7 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl flex flex-col items-start gap-gutter-md">
              <span className="w-12 h-12 rounded-md bg-primary text-on-primary inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  photo_camera
                </span>
              </span>
              <h3 className="font-headline text-headline-sm text-on-surface">
                Sign in to share your adventure
              </h3>
              <p className="font-body text-body-md text-on-surface-variant max-w-lg">
                Create a personal TrailRail account to publish trekking stories with your own
                photos, comment on other travellers&apos; posts, and manage everything from your
                dashboard.
              </p>
              <button
                type="button"
                onClick={() =>
                  onRequireAuth('Sign in or create an account to publish posts and leave comments.')
                }
                className="inline-flex items-center gap-2 px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  login
                </span>
                <span>Log In / Sign Up</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Photography Gallery */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="max-w-2xl flex flex-col gap-gutter-sm mb-gutter-xl">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
            See the World Through Their Eyes.
          </h2>
          <p className="font-body text-body-lg text-on-surface-variant text-pretty">
            Trail moments across mountains, forest paths, campsites, and local villages.
          </p>
        </div>

        <div className="columns-1 sm:columns-2 lg:columns-3 gap-gutter-md space-y-gutter-md">
          {communityPhotos.map((photo) => (
            <figure
              key={photo.id}
              className="break-inside-avoid rounded-lg overflow-hidden bg-surface-container-lowest border border-outline-variant group"
            >
              <button
                type="button"
                onClick={() => onOpenPhoto(photo)}
                className="w-full text-left block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary cursor-pointer"
              >
                <div className="overflow-hidden">
                  <TrailImage
                    src={photo.image}
                    alt={photo.alt}
                    fallbackLabel={photo.communityDateLabel}
                    className="w-full object-cover transition-transform duration-card-hover ease-card-hover group-hover:scale-[1.02]"
                  />
                </div>
                <figcaption className="p-gutter-md flex flex-col gap-1">
                  <div className="flex items-center justify-between text-label-sm text-on-surface-variant gap-2">
                    <span>{photo.handle}</span>
                    <span>{photo.communityDateLabel}</span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface text-balance">
                    {photo.communityCaption}
                  </p>
                </figcaption>
              </button>
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}
