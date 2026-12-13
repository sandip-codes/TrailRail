import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  CHECKLIST_CATEGORIES,
  CTA_MOUNTAINS_IMAGE,
  DESTINATIONS,
  DESTINATIONS_BY_ID,
  GALLERY_PHOTOS,
  HERO_SUNRISE_POSTER,
  HERO_SUNRISE_VIDEO,
  TRAVEL_MONTHS,
  formatINR,
  type ChecklistCategory,
  type ChecklistItem,
  type CommunityStory,
  type DestinationId,
  type GalleryPhoto,
  type RouteName,
} from '../data/trailData';
import { TrailImage } from '../components/TrailImage';
import { trackFeatureEvent } from '../services/analyticsService';

interface HomePageProps {
  checklistItems: ChecklistItem[];
  onToggleChecklistItem: (id: number) => void;
  stories: CommunityStory[];
  onNavigate: (route: RouteName, sectionId?: string) => void;
  onSelectDestination: (id: DestinationId) => void;
  onOpenBudgetWithDest: (id: DestinationId, days?: number) => void;
  onOpenPhoto: (photo: GalleryPhoto) => void;
  savedDestIds: Set<DestinationId>;
  onToggleBucketDest: (id: DestinationId) => void;
}

type BudgetFilter = 'all' | 'low' | 'mid' | 'high';
type DurationFilter = 'all' | 'short' | 'medium' | 'long';
type TransportMode = 'bus' | 'train' | 'private';
type StayType = 'homestay' | 'camp' | 'guided';
type FoodTier = 'budget' | 'standard' | 'comfort';

export function HomePage({
  checklistItems,
  onToggleChecklistItem,
  stories,
  onNavigate,
  onSelectDestination,
  onOpenBudgetWithDest,
  onOpenPhoto,
  savedDestIds,
  onToggleBucketDest,
}: HomePageProps) {
  // Explore search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('all');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all');
  const [seasonFilter, setSeasonFilter] = useState('all');

  // Checklist preview category tab
  const [activeChecklistCat, setActiveChecklistCat] = useState<ChecklistCategory>('All');

  // Home budget planner preview state
  const [budgetDest, setBudgetDest] = useState<DestinationId>('triund');
  const [budgetTravellers, setBudgetTravellers] = useState(2);
  const [budgetDays, setBudgetDays] = useState(4);
  const [budgetTransport, setBudgetTransport] = useState<TransportMode>('bus');
  const [budgetStay, setBudgetStay] = useState<StayType>('homestay');
  const [budgetFood, setBudgetFood] = useState<FoodTier>('budget');

  // Seasonal month selector
  const [activeMonth, setActiveMonth] = useState<string>('Oct');
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Hero sunset video playback & reduced-motion / fallback state
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const videoEl = heroVideoRef.current;
    if (!videoEl || prefersReducedMotion || videoError) return;
    videoEl.muted = true;
    videoEl.defaultMuted = true;
    void videoEl.play().catch(() => {
      // Browser autoplay restriction: keep poster/fallback visible seamlessly
    });
  }, [prefersReducedMotion, videoError]);

  const creatorEmail = 'connect.sandipbiswas@gmail.com';

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(creatorEmail);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      setCopiedEmail(false);
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setStateFilter('all');
    setDifficultyFilter('all');
    setBudgetFilter('all');
    setDurationFilter('all');
    setSeasonFilter('all');
  };

  const handleHeroSearch = (e: FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      trackFeatureEvent('destination_search', {
        route: 'home',
        detail: searchQuery.trim().slice(0, 60),
        cooldownMs: 4000,
      });
    }
    scrollToSection('explore');
  };

  const filteredDestinations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return DESTINATIONS.filter((d) => {
      if (query) {
        const hay = `${d.name} ${d.state} ${d.difficulty} ${d.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      if (stateFilter !== 'all' && d.state !== stateFilter) return false;
      if (difficultyFilter !== 'all' && d.difficulty !== difficultyFilter) return false;
      if (budgetFilter === 'low' && d.budgetValue >= 8000) return false;
      if (budgetFilter === 'mid' && (d.budgetValue < 8000 || d.budgetValue > 15000)) return false;
      if (budgetFilter === 'high' && d.budgetValue <= 15000) return false;
      if (durationFilter === 'short' && d.durationDays > 4) return false;
      if (durationFilter === 'medium' && (d.durationDays < 5 || d.durationDays > 7)) return false;
      if (durationFilter === 'long' && d.durationDays < 8) return false;
      if (seasonFilter !== 'all' && !d.season.includes(seasonFilter as (typeof d.season)[number])) {
        return false;
      }
      return true;
    });
  }, [searchQuery, stateFilter, difficultyFilter, budgetFilter, durationFilter, seasonFilter]);

  // Checklist metrics
  const totalItems = checklistItems.length;
  const packedItems = checklistItems.filter((item) => item.packed).length;
  const remainingItems = totalItems - packedItems;
  const readinessPct = totalItems === 0 ? 0 : Math.round((packedItems / totalItems) * 100);

  const visibleChecklist = useMemo(
    () =>
      activeChecklistCat === 'All'
        ? checklistItems
        : checklistItems.filter((item) => item.category === activeChecklistCat),
    [checklistItems, activeChecklistCat],
  );

  // Budget preview calculation
  const budgetBreakdown = useMemo(() => {
    const dest = DESTINATIONS_BY_ID[budgetDest] ?? DESTINATIONS_BY_ID.triund;
    const travellers = Math.max(1, budgetTravellers || 1);
    const days = Math.max(1, budgetDays || 1);
    const transportMult = budgetTransport === 'bus' ? 1 : budgetTransport === 'train' ? 1.45 : 2.6;
    const stayPerNight = budgetStay === 'homestay' ? 450 : budgetStay === 'camp' ? 350 : 1100;
    const foodPerDay = budgetFood === 'budget' ? 300 : budgetFood === 'standard' ? 500 : 800;

    const cTransport = dest.baseTransport * transportMult * travellers;
    const cStay = stayPerNight * days * travellers;
    const cFood = foodPerDay * days * travellers;
    const cPermits = dest.permitPerPerson * travellers;
    const cEquip = (budgetStay === 'guided' ? 0 : 500) * travellers;
    const cMisc = 400 * travellers;
    const total = cTransport + cStay + cFood + cPermits + cEquip + cMisc;
    const perPerson = total / travellers;

    const tip =
      budgetTransport === 'private'
        ? 'Switching from a private cab to overnight state buses or shared jeeps can cut your transport cost by nearly half.'
        : 'Travelling in a group of 3–4 and renting sleeping bags at the base village keeps per-person expenses low.';

    return {
      label: `${dest.name}, ${dest.state} • ${days} ${days === 1 ? 'Day' : 'Days'}`,
      total,
      perPerson,
      cTransport,
      cStay,
      cFood,
      cPermits,
      cEquip,
      cMisc,
      tip,
    };
  }, [budgetDest, budgetTravellers, budgetDays, budgetTransport, budgetStay, budgetFood]);

  const activeMonthInfo =
    TRAVEL_MONTHS.find((m) => m.label === activeMonth) ?? TRAVEL_MONTHS[9];

  const featuredStories = stories.slice(0, 3);

  const handleEstimateFromCard = (id: DestinationId) => {
    const dest = DESTINATIONS_BY_ID[id];
    setBudgetDest(id);
    if (dest) setBudgetDays(dest.defaultPlannerDays);
    scrollToSection('budget');
  };

  const handleBrowseBeginnerTrails = () => {
    resetAllFilters();
    setDifficultyFilter('Easy');
    scrollToSection('explore');
  };

  const handleSelectSeasonCard = (season: 'Spring' | 'Summer' | 'Monsoon' | 'Winter') => {
    resetAllFilters();
    if (season === 'Monsoon') {
      setSearchQuery('Valley of Flowers');
      setActiveMonth('Jul');
    } else {
      setSeasonFilter(season);
    }
    scrollToSection('explore');
  };

  return (
    <main className="flex-1">
      {/* 1. HERO SECTION */}
      <section
        id="home"
        className="relative overflow-hidden bg-deep-charcoal min-h-screen min-h-[100svh] flex items-center"
      >
        <TrailImage
          src={HERO_SUNRISE_POSTER}
          alt="Majestic snow-covered Himalayan mountain peaks at golden sunrise with drifting valley clouds"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />

        {!prefersReducedMotion && !videoError && (
          <video
            ref={heroVideoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster={HERO_SUNRISE_POSTER}
            aria-hidden="true"
            onLoadedData={() => setVideoReady(true)}
            onCanPlay={() => setVideoReady(true)}
            onError={() => setVideoError(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none transition-opacity duration-700 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <source src={HERO_SUNRISE_VIDEO} type="video/mp4" />
          </video>
        )}

        <div
          className="absolute inset-0 bg-gradient-to-r from-deep-charcoal/75 via-deep-charcoal/45 to-deep-charcoal/25"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-deep-charcoal/40 via-transparent to-deep-charcoal/65"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-16 md:py-24 flex flex-col items-start gap-gutter-lg">
          <div className="max-w-3xl flex flex-col gap-gutter-md">
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-primary text-balance">
              time to getting busy to{' '}
              <img
                src="/assets/aistudio/7044E9A0-D650-4111-8931-59AC9C0DA0CE_d8489baf.png"
                alt="buzzy"
                className="inline-block h-[2.3em] w-[2.3em] object-contain align-middle -my-[0.6em] -ml-[0.02em] -mr-[0.35em] -translate-y-[0.28em] brightness-125 contrast-110 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)] select-none"
              />
            </h1>
            <p className="font-headline text-headline-sm md:text-headline-md text-secondary leading-relaxed text-balance">
              Do{' '}
              <span className="inline-block bg-[#C09366] text-white px-2.5 py-0.5 rounded-md leading-snug animate-trekking-shake">
                TREKKING
              </span>{' '}
              ! DARR ki maa ki{' '}
              <span className="inline-block bg-[#C09366] text-white px-2.5 py-0.5 rounded-md leading-snug">
                ASHIRWAD
              </span>{' '}
              se
            </p>
            <p className="font-body text-body-lg text-warm-cream max-w-2xl text-pretty">
              Discover incredible places, prepare your backpack, plan your budget, and learn from
              people who have already been there. Everything you need to travel confidently, in one
              place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-md">
            <button
              type="button"
              onClick={() => scrollToSection('explore')}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3.5 rounded-md bg-primary text-on-primary hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warm-cream transition-colors duration-state-change ease-state-change whitespace-nowrap cursor-pointer"
            >
              <span className="font-body text-label-lg">Explore Destinations</span>
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                arrow_forward
              </span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('start-here')}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3.5 rounded-md bg-secondary text-on-secondary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warm-cream transition-opacity duration-state-change ease-state-change whitespace-nowrap cursor-pointer"
            >
              <span className="font-body text-label-lg">Plan Your First Trek</span>
            </button>
          </div>

          {/* Destination Search Bar */}
          <form
            onSubmit={handleHeroSearch}
            className="w-full max-w-3xl mt-2 bg-surface-container-lowest rounded-lg p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border border-outline-variant"
          >
            <label htmlFor="heroSearchInput" className="sr-only">
              Search destinations, states, trekking or camping locations
            </label>
            <div className="relative flex-1 flex items-center">
              <span
                aria-hidden="true"
                className="material-symbols-outlined absolute left-3 text-on-surface-variant"
              >
                search
              </span>
              <input
                id="heroSearchInput"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Where do you want your next adventure to begin?"
                className="w-full pl-10 pr-gutter-md py-3 rounded-md bg-transparent border-0 text-on-surface placeholder:text-on-surface-variant focus:outline-none font-body text-body-md"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors duration-state-change font-body text-label-lg whitespace-nowrap cursor-pointer"
            >
              <span>Search Trails</span>
            </button>
          </form>
        </div>
      </section>

      {/* Trust Statement Bar */}
      <div className="bg-surface-container-low border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-4 flex flex-wrap items-center justify-between gap-gutter-md">
          <p className="font-body text-label-lg text-on-surface flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-primary text-xl" aria-hidden="true">
              verified
            </span>
            <span>Built for beginners. Inspired by explorers. Powered by real experiences.</span>
          </p>
          <span className="font-body text-body-sm text-on-surface-variant">
            West Bengal • Sikkim • Himachal Pradesh • Uttarakhand
          </span>
        </div>
      </div>

      {/* 2. EXPLORE DESTINATIONS */}
      <section id="explore" className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg mb-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Find Your Next Adventure.
            </h2>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              From peaceful mountain villages to challenging Himalayan trails, discover places worth
              exploring.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllFilters}
            className="self-start md:self-auto inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container transition-colors duration-state-change font-body text-label-lg whitespace-nowrap cursor-pointer"
          >
            <span>View All Destinations</span>
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              grid_view
            </span>
          </button>
        </div>

        {/* Filter Controls */}
        <div className="bg-surface-container-low rounded-lg p-gutter-md md:p-gutter-lg border border-outline-variant mb-gutter-xl flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-on-surface-variant">State</span>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All States</option>
                <option value="West Bengal">West Bengal</option>
                <option value="Sikkim">Sikkim</option>
                <option value="Himachal Pradesh">Himachal Pradesh</option>
                <option value="Uttarakhand">Uttarakhand</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-on-surface-variant">Difficulty</span>
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All Levels</option>
                <option value="Easy">Easy (First-Timers)</option>
                <option value="Moderate">Moderate</option>
                <option value="Challenging">Challenging</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-on-surface-variant">
                Budget (Illustrative)
              </span>
              <select
                value={budgetFilter}
                onChange={(e) => setBudgetFilter(e.target.value as BudgetFilter)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">Any Budget</option>
                <option value="low">Under ₹8,000</option>
                <option value="mid">₹8,000 – ₹15,000</option>
                <option value="high">₹15,000+</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-on-surface-variant">Duration</span>
              <select
                value={durationFilter}
                onChange={(e) => setDurationFilter(e.target.value as DurationFilter)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">Any Duration</option>
                <option value="short">2 – 4 Days</option>
                <option value="medium">5 – 7 Days</option>
                <option value="long">8+ Days</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-on-surface-variant">Best Season</span>
              <select
                value={seasonFilter}
                onChange={(e) => setSeasonFilter(e.target.value)}
                className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All Seasons</option>
                <option value="Spring">Spring</option>
                <option value="Summer">Summer</option>
                <option value="Autumn">Autumn</option>
                <option value="Winter">Winter</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-2 border-t border-outline-variant">
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Showing {filteredDestinations.length} of {DESTINATIONS.length} trails • *Illustrative
              starting estimates
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="font-body text-label-sm text-primary hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Destinations Grid */}
        {filteredDestinations.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
            {filteredDestinations.map((d) => {
              const isSaved = savedDestIds.has(d.id);
              return (
              <article
                key={d.id}
                className="relative group h-full rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex flex-col justify-between transition-transform duration-card-hover ease-card-hover hover:-translate-y-1"
              >
                <button
                  type="button"
                  onClick={() => onToggleBucketDest(d.id)}
                  aria-label={isSaved ? `Remove ${d.name} from bucket list` : `Save ${d.name} to bucket list`}
                  aria-pressed={isSaved}
                  title={isSaved ? 'Saved in Bucket List' : 'Save to Bucket List'}
                  className={`absolute top-3 right-3 z-10 inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors cursor-pointer ${
                    isSaved
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest/90 text-on-surface border-outline-variant hover:border-primary'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-lg ${isSaved ? 'icon-filled' : ''}`}
                    aria-hidden="true"
                  >
                    {isSaved ? 'bookmark' : 'bookmark_border'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDestination(d.id)}
                  className="text-left flex flex-col flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary cursor-pointer"
                >
                  <div className="relative h-48 w-full overflow-hidden bg-surface-container">
                    <TrailImage
                      src={d.image}
                      alt={d.alt}
                      fallbackLabel={d.name}
                      className="w-full h-full object-cover transition-transform duration-card-hover ease-card-hover group-hover:scale-[1.03]"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-surface-container-lowest/95 text-on-surface font-body text-label-sm">
                      {d.difficulty}
                    </span>
                  </div>
                  <div className="p-gutter-md flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-sm text-primary">{d.state}</span>
                    <h3 className="font-headline text-headline-sm text-on-surface group-hover:text-primary transition-colors">
                      {d.name}
                    </h3>
                    <div className="pt-1 flex flex-col gap-1 text-body-sm text-on-surface-variant">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-base" aria-hidden="true">
                          calendar_month
                        </span>
                        <span>{d.seasonLabel}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-base" aria-hidden="true">
                          schedule
                        </span>
                        <span>{d.durationLabel}</span>
                      </div>
                    </div>
                  </div>
                </button>
                <footer className="px-gutter-md py-3 border-t border-outline-variant bg-surface-container-low/50 flex items-center justify-between gap-2">
                  <span className="font-mono text-body-sm text-on-surface tabular-nums">
                    {d.budgetLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEstimateFromCard(d.id)}
                    className="font-body text-label-sm text-primary hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Estimate Cost
                  </button>
                </footer>
              </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-xl text-center">
            <span
              className="material-symbols-outlined text-4xl text-on-surface-variant mb-2"
              aria-hidden="true"
            >
              hiking
            </span>
            <h3 className="font-headline text-headline-sm text-on-surface mb-1">
              No matching trails found
            </h3>
            <p className="font-body text-body-md text-on-surface-variant mb-4">
              Try clearing a filter or searching by state name like Sikkim or Uttarakhand.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg cursor-pointer"
            >
              Show All Destinations
            </button>
          </div>
        )}
      </section>

      {/* 3. PLAN YOUR FIRST ADVENTURE */}
      <section
        id="start-here"
        className="bg-surface-container-low border-y border-outline-variant py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm mb-gutter-xl">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Never Been Trekking Before? Start Here.
            </h2>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Everything you need to know before stepping onto your first trail.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
            <article className="h-full rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md transition-transform duration-card-hover ease-card-hover hover:-translate-y-1">
              <div className="flex flex-col gap-gutter-md">
                <div className="w-12 h-12 rounded-md bg-primary text-on-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                    map
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Choose Your Destination
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Discover beginner-friendly trekking routes and understand their difficulty,
                    duration, and requirements.
                  </p>
                </div>
              </div>
              <footer className="pt-gutter-sm border-t border-outline-variant">
                <button
                  type="button"
                  onClick={handleBrowseBeginnerTrails}
                  className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-primary hover:underline cursor-pointer"
                >
                  <span>Browse Beginner Trails</span>
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>

            <article className="h-full rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md transition-transform duration-card-hover ease-card-hover hover:-translate-y-1">
              <div className="flex flex-col gap-gutter-md">
                <div className="w-12 h-12 rounded-md bg-secondary text-on-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                    backpack
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Know What to Carry
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Explore essential trekking equipment, clothing, camping gear, and personal
                    essentials.
                  </p>
                </div>
              </div>
              <footer className="pt-gutter-sm border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => onNavigate('checklist')}
                  className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-primary hover:underline cursor-pointer"
                >
                  <span>Open Packing Guide</span>
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>

            <article className="h-full rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md transition-transform duration-card-hover ease-card-hover hover:-translate-y-1">
              <div className="flex flex-col gap-gutter-md">
                <div className="w-12 h-12 rounded-md bg-primary text-on-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                    account_balance_wallet
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-title-md text-on-surface">Plan Your Budget</h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Estimate transportation, food, accommodation, permits, and equipment expenses.
                  </p>
                </div>
              </div>
              <footer className="pt-gutter-sm border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => onNavigate('budget')}
                  className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-primary hover:underline cursor-pointer"
                >
                  <span>Estimate Trip Cost</span>
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>

            <article className="h-full rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md transition-transform duration-card-hover ease-card-hover hover:-translate-y-1">
              <div className="flex flex-col gap-gutter-md">
                <div className="w-12 h-12 rounded-md bg-secondary text-on-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                    health_and_safety
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Learn Before You Go
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Understand mountain safety, weather conditions, navigation, and responsible
                    trekking.
                  </p>
                </div>
              </div>
              <footer className="pt-gutter-sm border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() => scrollToSection('seasons')}
                  className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-primary hover:underline cursor-pointer"
                >
                  <span>Read Safety &amp; Seasons</span>
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>
          </div>
        </div>
      </section>

      {/* 4. BACKPACKING CHECKLIST PREVIEW */}
      <section id="checklist" className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Column: Intro + Progress */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
                Pack Smart. Travel Light.
              </h2>
              <p className="font-body text-body-lg text-on-surface-variant text-pretty">
                Never forget an essential item before your next adventure.
              </p>
            </div>

            {/* Live Readiness Card */}
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  {packedItems}/{totalItems} Items Packed
                </span>
                <span className="font-body text-label-sm px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container tabular-nums whitespace-nowrap">
                  {remainingItems} Still Missing
                </span>
              </div>

              <div
                className="w-full h-3 rounded-full bg-surface-container overflow-hidden"
                role="progressbar"
                aria-label="Packing readiness progress"
                aria-valuenow={readinessPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <svg className="w-full h-full block" preserveAspectRatio="none" aria-hidden="true">
                  <rect
                    x="0"
                    y="0"
                    height="100%"
                    width={`${readinessPct}%`}
                    rx="6"
                    className="fill-primary transition-all duration-state-change"
                  />
                </svg>
              </div>

              <p className="font-body text-title-md text-primary tabular-nums">
                {readinessPct}% Ready for Your Adventure!
              </p>

              <p className="font-body text-body-sm text-on-surface-variant">
                Tick items as you pack. Progress saves locally in your browser and stays in sync
                with the full checklist tool.
              </p>

              <div className="pt-gutter-xs flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => onNavigate('checklist')}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors duration-state-change whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    checklist
                  </span>
                  <span className="font-body text-label-lg">Open Full Checklist</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Categories + Interactive Items */}
          <div className="lg:col-span-7 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div
              className="flex flex-wrap items-center gap-gutter-xs"
              role="group"
              aria-label="Checklist categories"
            >
              {CHECKLIST_CATEGORIES.map((cat) => {
                const isSelected = cat === activeChecklistCat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveChecklistCat(cat)}
                    className={`px-3 py-1.5 rounded-full text-label-sm font-body border transition-colors duration-state-change whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {visibleChecklist.map((item) => (
                <li key={item.id}>
                  <label
                    className={`flex items-center justify-between gap-2 p-3 rounded-md border cursor-pointer transition-colors duration-state-change ${
                      item.packed
                        ? 'bg-surface-container-low/60 border-outline-variant'
                        : 'bg-surface-container-lowest border-secondary'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={item.packed}
                        onChange={() => onToggleChecklistItem(item.id)}
                        className="w-4 h-4 rounded border-outline accent-primary focus:ring-primary shrink-0 cursor-pointer"
                      />
                      <span
                        className={`font-body text-body-sm truncate ${
                          item.packed
                            ? 'line-through text-on-surface-variant'
                            : 'text-on-surface font-medium'
                        }`}
                      >
                        {item.name}
                      </span>
                    </span>
                    {item.packed ? (
                      <span className="text-label-sm text-primary shrink-0">Packed</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-label-sm shrink-0 whitespace-nowrap">
                        Still Missing
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 5. BUDGET PLANNER PREVIEW */}
      <section
        id="budget"
        className="bg-surface-container-low border-y border-outline-variant py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm mb-gutter-xl">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Adventure Doesn&apos;t Have to Be Expensive.
            </h2>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Plan your journey according to your budget, not the other way around.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            {/* Inputs */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onOpenBudgetWithDest(budgetDest, budgetDays);
              }}
              className="lg:col-span-6 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
            >
              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Destination</span>
                <select
                  value={budgetDest}
                  onChange={(e) => setBudgetDest(e.target.value as DestinationId)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  {DESTINATIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}, {d.state}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">
                  Number of travellers
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={budgetTravellers}
                  onChange={(e) => setBudgetTravellers(Math.max(1, Number(e.target.value) || 1))}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Number of days</span>
                <input
                  type="number"
                  min={1}
                  max={21}
                  value={budgetDays}
                  onChange={(e) => setBudgetDays(Math.max(1, Number(e.target.value) || 1))}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Transportation</span>
                <select
                  value={budgetTransport}
                  onChange={(e) => setBudgetTransport(e.target.value as TransportMode)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="bus">Bus / Shared Jeep</option>
                  <option value="train">Train + Local Cab</option>
                  <option value="private">Private Cab</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Accommodation type</span>
                <select
                  value={budgetStay}
                  onChange={(e) => setBudgetStay(e.target.value as StayType)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="homestay">Homestay / Tea House</option>
                  <option value="camp">Shared Camp / Dorm</option>
                  <option value="guided">Guided Trek Package</option>
                </select>
              </label>

              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Food budget</span>
                <select
                  value={budgetFood}
                  onChange={(e) => setBudgetFood(e.target.value as FoodTier)}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="budget">Local Dhabas &amp; Trail Meals (Budget)</option>
                  <option value="standard">Standard Meals &amp; Snacks</option>
                  <option value="comfort">Comfort Cafes &amp; Extra Rations</option>
                </select>
              </label>

              <div className="sm:col-span-2 pt-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors duration-state-change font-body text-label-lg cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    calculate
                  </span>
                  <span>Calculate My Trip Budget</span>
                </button>
              </div>
            </form>

            {/* Output Breakdown */}
            <div className="lg:col-span-6 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-md border-b border-outline-variant">
                <div>
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Illustrative Planning Estimate
                  </span>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    {budgetBreakdown.label}
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-body text-label-sm whitespace-nowrap">
                  Sample Calculator
                </span>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="rounded-md bg-surface-container-low p-gutter-md">
                  <span className="font-body text-body-sm text-on-surface-variant block">
                    Estimated Total
                  </span>
                  <span className="font-mono text-headline-md text-primary tabular-nums">
                    {formatINR(budgetBreakdown.total)}
                  </span>
                </div>
                <div className="rounded-md bg-surface-container-low p-gutter-md">
                  <span className="font-body text-body-sm text-on-surface-variant block">
                    Per-Person Estimate
                  </span>
                  <span className="font-mono text-headline-md text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.perPerson)}
                  </span>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-gutter-lg gap-y-gutter-sm text-body-sm">
                <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/60">
                  <dt className="text-on-surface-variant">Transportation</dt>
                  <dd className="font-mono text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.cTransport)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/60">
                  <dt className="text-on-surface-variant">Accommodation</dt>
                  <dd className="font-mono text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.cStay)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/60">
                  <dt className="text-on-surface-variant">Food</dt>
                  <dd className="font-mono text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.cFood)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/60">
                  <dt className="text-on-surface-variant">Permits &amp; activities</dt>
                  <dd className="font-mono text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.cPermits)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/60">
                  <dt className="text-on-surface-variant">Equipment rental</dt>
                  <dd className="font-mono text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.cEquip)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-outline-variant/60">
                  <dt className="text-on-surface-variant">Miscellaneous buffer</dt>
                  <dd className="font-mono text-on-surface tabular-nums">
                    {formatINR(budgetBreakdown.cMisc)}
                  </dd>
                </div>
              </dl>

              <div className="rounded-md bg-surface-container p-gutter-md flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-primary text-xl mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  tips_and_updates
                </span>
                <p className="font-body text-body-sm text-on-surface">
                  <strong>Budget-saving tip:</strong> {budgetBreakdown.tip}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. REAL TRAVELLER EXPERIENCES */}
      <section id="community" className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg mb-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="px-3 py-1 rounded-full bg-surface-container text-on-surface font-body text-label-sm">
                Sample Stories (Demonstration Data)
              </span>
            </div>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Real Journeys. Real Experiences.
            </h2>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Get insights from people who have actually explored these places.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('community', 'share-form')}
            className="self-start md:self-auto inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              rate_review
            </span>
            <span>Share Your Experience</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
          {featuredStories.map((st) => (
            <article
              key={st.id}
              className="h-full rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex flex-col justify-between"
            >
              <div>
                <TrailImage
                  src={st.image}
                  alt={`${st.dest} trail scenery`}
                  fallbackLabel={st.dest}
                  className="w-full h-48 object-cover"
                />
                <div className="p-gutter-lg flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-headline text-title-md text-on-surface">{st.handle}</h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {st.dest}, {st.state} • {st.date}
                      </p>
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
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">
                    {st.quote}
                  </p>
                </div>
              </div>
              <footer className="px-gutter-lg py-gutter-md border-t border-outline-variant flex items-center justify-between">
                <span className="font-mono text-mono-md text-on-surface-variant tabular-nums">
                  Approx. ₹{st.spend} (Sample)
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="font-body text-label-lg text-primary hover:underline cursor-pointer"
                >
                  Read More
                </button>
              </footer>
            </article>
          ))}
        </div>
      </section>

      {/* 7. TRAVELLER PHOTOGRAPHY GALLERY */}
      <section className="bg-surface-container-low border-y border-outline-variant py-section">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg mb-gutter-xl">
            <div className="max-w-2xl flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
                See the World Through Their Eyes.
              </h2>
              <p className="font-body text-body-lg text-on-surface-variant text-pretty">
                Moments captured on forest trails, high-altitude lakes, village paths, and ridge
                campsites.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('community', 'share-form')}
              className="self-start md:self-auto inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                add_a_photo
              </span>
              <span>Share Your Adventure</span>
            </button>
          </div>

          <div className="columns-1 sm:columns-2 lg:columns-3 gap-gutter-md space-y-gutter-md">
            {GALLERY_PHOTOS.map((photo) => (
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
                      fallbackLabel={photo.locationLabel}
                      className="w-full object-cover transition-transform duration-card-hover ease-card-hover group-hover:scale-[1.02]"
                    />
                  </div>
                  <figcaption className="p-gutter-md flex flex-col gap-1">
                    <div className="flex items-center justify-between text-label-sm text-on-surface-variant gap-2">
                      <span>{photo.handle}</span>
                      <span>{photo.locationLabel}</span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface text-balance">
                      {photo.caption}
                    </p>
                  </figcaption>
                </button>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 8. SEASONAL TRAVEL INSIGHTS */}
      <section id="seasons" className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg mb-gutter-xl">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Every Destination Has Its Perfect Season.
            </h2>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Timing shapes trail safety, visibility, and comfort. Pick a travel month or season to
              see where conditions align.
            </p>
          </div>
        </div>

        {/* Month Selector */}
        <div className="mb-gutter-xl flex flex-col gap-gutter-sm">
          <span className="font-body text-label-sm text-on-surface-variant">
            Explore by preferred travel month:
          </span>
          <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Travel months">
            {TRAVEL_MONTHS.map((m) => {
              const isSelected = m.label === activeMonth;
              return (
                <button
                  key={m.label}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveMonth(m.label)}
                  className={`px-3 py-1.5 rounded-full font-body text-label-sm border transition-colors duration-state-change whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container-low'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <p className="font-body text-body-md text-primary pt-1">
            {activeMonthInfo.label}: {activeMonthInfo.note}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
          <button
            type="button"
            onClick={() => handleSelectSeasonCard('Spring')}
            className="text-left h-full rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg flex flex-col gap-gutter-sm transition-colors cursor-pointer"
          >
            <div className="w-full flex items-center justify-between">
              <span className="w-10 h-10 rounded-md bg-secondary-container text-on-secondary-container flex items-center justify-center">
                <span className="material-symbols-outlined" aria-hidden="true">
                  local_florist
                </span>
              </span>
              <span className="font-mono text-label-sm text-on-surface-variant">Mar – May</span>
            </div>
            <h3 className="font-headline text-title-md text-on-surface">Spring</h3>
            <p className="font-body text-body-md text-on-surface-variant">
              Flowers, greenery, and pleasant trekking conditions across rhododendron ridges like
              Sandakphu and Dzongri.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSeasonCard('Summer')}
            className="text-left h-full rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg flex flex-col gap-gutter-sm transition-colors cursor-pointer"
          >
            <div className="w-full flex items-center justify-between">
              <span className="w-10 h-10 rounded-md bg-secondary-container text-on-secondary-container flex items-center justify-center">
                <span className="material-symbols-outlined" aria-hidden="true">
                  wb_sunny
                </span>
              </span>
              <span className="font-mono text-label-sm text-on-surface-variant">May – Jun</span>
            </div>
            <h3 className="font-headline text-title-md text-on-surface">Summer</h3>
            <p className="font-body text-body-md text-on-surface-variant">
              Mountain escapes and high-altitude adventures as snow melts along passes like Hampta
              Pass and Triund.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSeasonCard('Monsoon')}
            className="text-left h-full rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg flex flex-col gap-gutter-sm transition-colors cursor-pointer"
          >
            <div className="w-full flex items-center justify-between">
              <span className="w-10 h-10 rounded-md bg-surface-container text-on-surface flex items-center justify-center">
                <span className="material-symbols-outlined" aria-hidden="true">
                  rainy
                </span>
              </span>
              <span className="font-mono text-label-sm text-warning">Jul – Sep</span>
            </div>
            <h3 className="font-headline text-title-md text-on-surface">Monsoon</h3>
            <p className="font-body text-body-md text-on-surface-variant">
              Rain-soaked landscapes with additional trail and landslide risks. Only select
              sheltered valleys like Valley of Flowers are suited.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSeasonCard('Winter')}
            className="text-left h-full rounded-lg bg-surface-container-lowest border border-outline-variant hover:border-primary p-gutter-lg flex flex-col gap-gutter-sm transition-colors cursor-pointer"
          >
            <div className="w-full flex items-center justify-between">
              <span className="w-10 h-10 rounded-md bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined" aria-hidden="true">
                  ac_unit
                </span>
              </span>
              <span className="font-mono text-label-sm text-on-surface-variant">Dec – Feb</span>
            </div>
            <h3 className="font-headline text-title-md text-on-surface">Winter</h3>
            <p className="font-body text-body-md text-on-surface-variant">
              Snow-covered destinations and winter trekking opportunities such as Kedarkantha with
              proper cold-weather layers.
            </p>
          </button>
        </div>
      </section>

      {/* 9. CONTACT THE CREATOR */}
      <section
        id="contact"
        className="bg-surface-container-low border-t border-outline-variant py-section"
      >
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl">
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-4 relative bg-surface-container min-h-[320px] sm:min-h-[380px] lg:min-h-[340px]">
              <TrailImage
                src="/assets/aistudio/IMG_4143_bc8058fa.PNG"
                alt="Portrait of Sandip Biswas, creator of TrailRail"
                fallbackLabel="Sandip Biswas"
                className="w-full h-80 sm:h-96 lg:absolute lg:inset-0 lg:h-full object-cover object-center"
              />
            </div>

            <div className="lg:col-span-8 p-gutter-lg md:p-gutter-xl flex flex-col justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-body text-label-sm text-primary uppercase tracking-wider">
                  Contact the Creator
                </span>
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
                  Sandip Biswas
                </h2>
                <p className="font-body text-body-lg text-on-surface-variant max-w-2xl text-pretty">
                  Have a trail suggestion, local route update, feedback, or collaboration idea for
                  TrailRail? Feel free to reach out directly.
                </p>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-md border-t border-outline-variant">
                <div className="flex items-start gap-gutter-sm rounded-md bg-surface-container-low p-gutter-md">
                  <span className="w-10 h-10 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">
                      mail
                    </span>
                  </span>
                  <div className="min-w-0">
                    <dt className="font-body text-label-sm text-on-surface-variant">Email</dt>
                    <dd className="font-body text-body-md text-on-surface font-medium break-all">
                      <a
                        href={`mailto:${creatorEmail}`}
                        className="hover:text-primary hover:underline"
                      >
                        {creatorEmail}
                      </a>
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-gutter-sm rounded-md bg-surface-container-low p-gutter-md">
                  <span className="w-10 h-10 rounded-md bg-secondary text-on-secondary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">
                      location_on
                    </span>
                  </span>
                  <div>
                    <dt className="font-body text-label-sm text-on-surface-variant">Address</dt>
                    <dd className="font-body text-body-md text-on-surface font-medium">
                      Bethuadahari, Nadia, West Bengal, India
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <a
                  href={`mailto:${creatorEmail}?subject=Hello%20from%20TrailRail`}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change font-body text-label-lg whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    send
                  </span>
                  <span>Send an Email</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-3 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change font-body text-label-lg whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    {copiedEmail ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedEmail ? 'Email Copied' : 'Copy Email'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 10. FINAL CALL TO ACTION */}
      <section className="relative overflow-hidden bg-deep-charcoal">
        <TrailImage
          src={CTA_MOUNTAINS_IMAGE}
          alt="Layered Himalayan mountain ridges at dusk"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-deep-charcoal/65" aria-hidden="true" />
        <div className="relative z-10 max-w-4xl mx-auto px-gutter-md md:px-gutter-xl py-20 md:py-24 text-center flex flex-col items-center gap-gutter-md">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-primary text-balance">
            The Mountains Are Calling. Are You Ready?
          </h2>
          <p className="font-body text-body-lg text-warm-cream max-w-2xl text-pretty">
            Your first trek, your first backpacking journey, or your next great adventure begins
            with a little preparation.
          </p>
          <button
            type="button"
            onClick={() => scrollToSection('explore')}
            className="mt-2 inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3.5 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg whitespace-nowrap cursor-pointer"
          >
            <span>Start Exploring with TrailRail</span>
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              explore
            </span>
          </button>
        </div>
      </section>
    </main>
  );
}
