import type { ThemeMode, UserProfile } from '../data/accountStore';
import {
  DESTINATIONS,
  DESTINATIONS_BY_ID,
  IMAGES,
  type DestinationId,
  type GalleryPhoto,
  type RouteName,
} from '../data/trailData';
import { DEFAULT_TRAIL_MAPS, type TrailMapRecord } from '../data/trailMapsData';
import { TrailImage } from '../components/TrailImage';
import { TrailMapsSection } from '../components/maps/TrailMapsSection';
import { DestinationWeatherSection } from '../components/weather/DestinationWeatherSection';

interface DestinationDetailPageProps {
  destinationId: DestinationId;
  customRouteId?: string | null;
  trailMapsByDest: Record<string, TrailMapRecord>;
  customTrailMaps: TrailMapRecord[];
  themeMode: ThemeMode;
  currentUser: UserProfile | null;
  isAdmin: boolean;
  isSavedInBucket: boolean;
  onToggleBucketDest: (id: DestinationId) => void;
  onSelectDestination: (id: DestinationId) => void;
  onSelectCustomRoute: (destId: string) => void;
  onNavigate: (route: RouteName, sectionId?: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenPhoto: (photo: GalleryPhoto) => void;
  onOpenAdminMaps: () => void;
  onOpenBudgetWithDest: (id: DestinationId, days?: number) => void;
  onOpenChecklistForDest: (id: DestinationId) => void;
}

export function DestinationDetailPage({
  destinationId,
  customRouteId,
  trailMapsByDest,
  customTrailMaps,
  themeMode,
  currentUser,
  isAdmin,
  isSavedInBucket,
  onToggleBucketDest,
  onSelectDestination,
  onSelectCustomRoute,
  onNavigate,
  onOpenAuth,
  onOpenPhoto,
  onOpenAdminMaps,
  onOpenBudgetWithDest,
  onOpenChecklistForDest,
}: DestinationDetailPageProps) {
  const activeCustomMap = customRouteId ? trailMapsByDest[customRouteId] ?? null : null;
  const builtInTrail = DESTINATIONS_BY_ID[destinationId] ?? DESTINATIONS_BY_ID.sandakphu;
  const activeMapRecord =
    activeCustomMap ??
    trailMapsByDest[builtInTrail.id] ??
    DEFAULT_TRAIL_MAPS[builtInTrail.id] ??
    DEFAULT_TRAIL_MAPS.sandakphu;

  const trail = activeCustomMap
    ? {
        ...builtInTrail,
        id: builtInTrail.id,
        name: activeCustomMap.name,
        shortName: activeCustomMap.name,
        state: activeCustomMap.state,
        difficulty: activeCustomMap.difficulty,
        subtitle: `${activeCustomMap.region}${activeCustomMap.region ? ' • ' : ''}${activeCustomMap.state}`,
        durationLabel: activeCustomMap.typicalDuration || 'See map guide',
        altitude: activeCustomMap.maxElevationM
          ? `~${activeCustomMap.maxElevationM.toLocaleString('en-IN')} m`
          : 'Unverified',
        seasonLabel: activeCustomMap.seasonalAccessibility || 'Check local advisory',
        hub: activeCustomMap.checkpoints[0]?.name || activeCustomMap.region || activeCustomMap.state,
        overview: activeCustomMap.overview || 'Added via TrailRail Map Manager.',
        permits: activeCustomMap.statusNote || 'Confirm local forest permits before departure.',
        safety:
          activeCustomMap.safetyWarnings[0] ||
          'Confirm local weather and trail conditions prior to departure.',
        image: activeCustomMap.checkpoints.find((c) => c.photoUrl)?.photoUrl || IMAGES.sandakphu,
      }
    : builtInTrail;

  const scrollToTrailMaps = () => {
    document.getElementById('trail-maps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToWeather = () => {
    document.getElementById('live-weather')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main id="trail-detail" className="flex-1">
      {/* Contextual Breadcrumb & Destination Switcher */}
      <div className="bg-surface-container-low border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-3 flex flex-wrap items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => onNavigate('home', 'explore')}
            className="inline-flex items-center gap-1.5 font-body text-label-lg text-primary hover:underline whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Explore Destinations</span>
          </button>

          <div
            className="flex flex-wrap items-center gap-gutter-xs"
            role="group"
            aria-label="Switch destination guide"
          >
            {DESTINATIONS.map((dest) => {
              const active = !activeCustomMap && dest.id === builtInTrail.id;
              return (
                <button
                  key={dest.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectDestination(dest.id)}
                  className={`px-3 py-1 rounded-full font-body text-label-sm border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                  }`}
                >
                  {dest.shortName}
                </button>
              );
            })}
            {customTrailMaps.map((cm) => {
              const active = activeCustomMap?.destinationId === cm.destinationId;
              return (
                <button
                  key={cm.routeId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectCustomRoute(cm.destinationId)}
                  className={`px-3 py-1 rounded-full font-body text-label-sm border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                  }`}
                >
                  {cm.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-deep-charcoal min-h-[360px] md:min-h-[400px] flex items-end">
        <TrailImage
          src={trail.image}
          alt={`${trail.name} landscape`}
          fallbackLabel={trail.name}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-deep-charcoal/70" aria-hidden="true" />
        <div className="relative z-10 w-full">
          <div className="max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="px-3 py-1 rounded-full bg-surface-container-lowest/95 text-on-surface font-body text-label-sm">
                  {trail.state}
                </span>
                <span className="px-3 py-1 rounded-full bg-secondary text-on-secondary font-body text-label-sm">
                  {trail.difficulty}
                </span>
              </div>
              <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-primary text-balance">
                {trail.name}
              </h1>
              <p className="font-body text-body-lg text-warm-cream max-w-2xl text-pretty">
                {trail.subtitle}
              </p>
            </div>
            <div className="rounded-lg bg-surface-container-lowest/95 px-gutter-lg py-gutter-md flex flex-col gap-0.5 shrink-0">
              <span className="font-body text-label-sm text-on-surface-variant">
                Illustrative Starting Budget
              </span>
              <span className="font-mono text-headline-md text-primary tabular-nums">
                {trail.detailBudgetLabel}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Snapshot Metrics */}
      <section className="bg-surface-container-low border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md flex-1">
            <div className="flex flex-col">
              <span className="font-body text-label-sm text-on-surface-variant">Duration</span>
              <span className="font-mono text-title-md text-on-surface">{trail.durationLabel}</span>
            </div>
            <div className="flex flex-col">
              <span className="font-body text-label-sm text-on-surface-variant">Max Altitude</span>
              <span className="font-mono text-title-md text-on-surface tabular-nums">
                {trail.altitude}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-body text-label-sm text-on-surface-variant">Best Season</span>
              <span className="font-body text-title-md text-on-surface">{trail.seasonLabel}</span>
            </div>
            <div className="flex flex-col">
              <span className="font-body text-label-sm text-on-surface-variant">
                Base / Nearest Hub
              </span>
              <span className="font-body text-title-md text-on-surface">{trail.hub}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={scrollToWeather}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-surface-container-lowest border border-outline-variant hover:border-primary text-on-surface transition-colors font-body text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                partly_cloudy_day
              </span>
              <span>Live Weather</span>
            </button>
            <button
              type="button"
              onClick={scrollToTrailMaps}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                map
              </span>
              <span>Open Trail Map &amp; GPX</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Guide & Itinerary */}
          <div className="lg:col-span-8 flex flex-col gap-gutter-xl">
            {/* Beginner Overview */}
            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-md text-on-surface">
                Why This Trail Works for Beginners
              </h2>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                {trail.overview}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-2">
                <div className="rounded-md bg-surface-container-low p-gutter-md">
                  <span className="font-body text-label-lg text-on-surface block mb-1">
                    Permits &amp; Entry
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">{trail.permits}</p>
                </div>
                <div className="rounded-md bg-surface-container-low p-gutter-md">
                  <span className="font-body text-label-lg text-on-surface block mb-1">
                    Safety &amp; Weather Note
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">{trail.safety}</p>
                </div>
              </div>
            </article>

            {/* Sample Itinerary */}
            <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Sample Day-by-Day Route
                </h2>
                <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-body text-label-sm">
                  Illustrative Plan
                </span>
              </div>
              <ol className="flex flex-col gap-gutter-sm">
                {trail.itinerary.map((step, idx) => (
                  <li
                    key={step}
                    className="flex items-start gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant/60"
                  >
                    <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-mono text-label-sm flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="font-body text-body-md text-on-surface">{step}</span>
                  </li>
                ))}
              </ol>
            </article>
          </div>

          {/* Right Sidebar: Action Cards */}
          <aside className="lg:col-span-4 flex flex-col gap-gutter-lg">
            {/* Save to Bucket List */}
            <button
              type="button"
              onClick={() => onToggleBucketDest(trail.id)}
              aria-pressed={isSavedInBucket}
              className={`w-full inline-flex items-center justify-center gap-2 px-gutter-md py-3 rounded-md border font-body text-label-lg transition-colors cursor-pointer ${
                isSavedInBucket
                  ? 'bg-primary text-on-primary border-primary hover:bg-primary-container'
                  : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
              }`}
            >
              <span
                className={`material-symbols-outlined text-lg ${isSavedInBucket ? 'icon-filled' : ''}`}
                aria-hidden="true"
              >
                {isSavedInBucket ? 'bookmark_added' : 'bookmark_add'}
              </span>
              <span>{isSavedInBucket ? 'Saved in Bucket List' : 'Save to Bucket List'}</span>
            </button>

            {/* Plan Budget Card */}
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-10 h-10 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    account_balance_wallet
                  </span>
                </span>
                <div>
                  <h3 className="font-headline text-title-md text-on-surface">
                    Estimate Your Budget
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Customize transport &amp; stay
                  </p>
                </div>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                See how travelling solo vs. with friends changes your per-person cost for this
                route.
              </p>
              <button
                type="button"
                onClick={() => onOpenBudgetWithDest(trail.id, trail.defaultPlannerDays)}
                className="inline-flex items-center justify-center gap-2 px-gutter-md py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg cursor-pointer"
              >
                <span>Open Budget Planner</span>
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>

            {/* Gear Checklist Card */}
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-10 h-10 rounded-md bg-secondary text-on-secondary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    backpack
                  </span>
                </span>
                <div>
                  <h3 className="font-headline text-title-md text-on-surface">
                    Trail-Specific Gear
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Key items to pack first
                  </p>
                </div>
              </div>
              <ul className="flex flex-col gap-2 text-body-sm text-on-surface-variant">
                {trail.gear.map((gearItem) => (
                  <li key={gearItem} className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-primary text-base shrink-0"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span>{gearItem}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onOpenChecklistForDest(trail.id)}
                className="inline-flex items-center justify-center gap-2 px-gutter-md py-3 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg cursor-pointer"
              >
                <span>Open {trail.shortName} Checklist</span>
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  checklist
                </span>
              </button>
            </div>

            {/* Sample Community Note */}
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
              <span className="self-start px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-body text-label-sm">
                Sample Note (Demo Data)
              </span>
              <p className="font-body text-body-sm text-on-surface italic">{trail.quote}</p>
              <span className="font-body text-label-sm text-on-surface-variant">
                {trail.author}
              </span>
            </div>
          </aside>
        </div>
      </section>

      {/* Live Weather Dashboard, Forecast, Mountain Insights & Best Time to Visit */}
      <DestinationWeatherSection
        destinationId={trail.id}
        destinationName={trail.name}
        destinationState={trail.state}
        seasonLabel={trail.seasonLabel}
        isCustomRoute={Boolean(activeCustomMap)}
        mapRecord={activeMapRecord}
      />

      {/* Dedicated Trail Maps & Navigation System */}
      <TrailMapsSection
        mapRecord={activeMapRecord}
        themeMode={themeMode}
        currentUser={currentUser}
        onOpenAuth={onOpenAuth}
        onOpenPhoto={onOpenPhoto}
        onSelectSavedRoute={(destId) => {
          if (Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, destId)) {
            onSelectDestination(destId as DestinationId);
          } else {
            onSelectCustomRoute(destId);
          }
        }}
        onOpenAdminMaps={onOpenAdminMaps}
        isAdmin={isAdmin}
      />
    </main>
  );
}
