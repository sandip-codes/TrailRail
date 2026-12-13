import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  DESTINATIONS,
  DESTINATIONS_BY_ID,
  GEAR_RENTAL_OPTIONS,
  formatINR,
  type DestinationId,
  type RouteName,
} from '../data/trailData';
import { trackFeatureEvent } from '../services/analyticsService';

interface BudgetPlannerPageProps {
  initialDestId: DestinationId;
  initialDays?: number;
  onNavigate: (route: RouteName, sectionId?: string) => void;
}

type TransportMode = 'bus' | 'train' | 'private';
type StayType = 'homestay' | 'camp' | 'guided';
type FoodTier = 'budget' | 'standard' | 'comfort';
type PresetKey = 'student' | 'friends' | 'guided' | null;

const DEFAULT_GEAR_IDS = GEAR_RENTAL_OPTIONS.filter((g) => g.defaultChecked).map((g) => g.id);

export function BudgetPlannerPage({
  initialDestId,
  initialDays,
  onNavigate,
}: BudgetPlannerPageProps) {
  const [destId, setDestId] = useState<DestinationId>(initialDestId);
  const [travellers, setTravellers] = useState(2);
  const [days, setDays] = useState(initialDays ?? 3);
  const [transport, setTransport] = useState<TransportMode>('bus');
  const [stay, setStay] = useState<StayType>('homestay');
  const [food, setFood] = useState<FoodTier>('budget');
  const [selectedGearIds, setSelectedGearIds] = useState<string[]>(DEFAULT_GEAR_IDS);
  const [activePreset, setActivePreset] = useState<PresetKey>(null);

  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDestId(initialDestId);
    if (typeof initialDays === 'number' && initialDays >= 1) {
      setDays(initialDays);
    }
    setActivePreset(null);
  }, [initialDestId, initialDays]);

  const toggleGear = (id: string) => {
    setActivePreset(null);
    setSelectedGearIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const applyPreset = (preset: Exclude<PresetKey, null>) => {
    setActivePreset(preset);
    trackFeatureEvent('budget_calculator_use', {
      destId: preset === 'student' ? 'triund' : preset === 'friends' ? 'sandakphu' : 'kedarkantha',
      route: 'budget',
      detail: preset,
    });
    if (preset === 'student') {
      setDestId('triund');
      setTravellers(1);
      setDays(2);
      setTransport('bus');
      setStay('camp');
      setFood('budget');
    } else if (preset === 'friends') {
      setDestId('sandakphu');
      setTravellers(4);
      setDays(6);
      setTransport('train');
      setStay('homestay');
      setFood('standard');
    } else if (preset === 'guided') {
      setDestId('kedarkantha');
      setTravellers(2);
      setDays(5);
      setTransport('bus');
      setStay('guided');
      setFood('standard');
    }
  };

  const resetDefaults = () => {
    setDestId('triund');
    setTravellers(2);
    setDays(3);
    setTransport('bus');
    setStay('homestay');
    setFood('budget');
    setSelectedGearIds(DEFAULT_GEAR_IDS);
    setActivePreset(null);
  };

  const calculation = useMemo(() => {
    const d = DESTINATIONS_BY_ID[destId] ?? DESTINATIONS_BY_ID.triund;
    const safeTravellers = Math.max(1, travellers || 1);
    const safeDays = Math.max(1, days || 1);
    const tMult = transport === 'bus' ? 1 : transport === 'train' ? 1.45 : 2.6;
    const stayRate = stay === 'homestay' ? 450 : stay === 'camp' ? 350 : 1100;
    const foodRate = food === 'budget' ? 300 : food === 'standard' ? 500 : 800;

    let gearPerPerson = GEAR_RENTAL_OPTIONS.reduce(
      (sum, option) => (selectedGearIds.includes(option.id) ? sum + option.cost : sum),
      0,
    );
    if (stay === 'guided') gearPerPerson = 0;

    const cTransport = d.baseTransport * tMult * safeTravellers;
    const cStay = stayRate * safeDays * safeTravellers;
    const cFood = foodRate * safeDays * safeTravellers;
    const cPermits = d.permitPerPerson * safeTravellers;
    const cEquip = gearPerPerson * safeTravellers;
    const cMisc = 400 * safeTravellers;

    const total = cTransport + cStay + cFood + cPermits + cEquip + cMisc;
    const perPerson = total / safeTravellers;

    const pctT = total > 0 ? Math.round((cTransport / total) * 100) : 0;
    const pctS = total > 0 ? Math.round((cStay / total) * 100) : 0;
    const pctF = total > 0 ? Math.round((cFood / total) * 100) : 0;
    const pctO = Math.max(0, 100 - pctT - pctS - pctF);

    let tip =
      'Travelling by overnight state bus and sharing a homestay room keeps per-person expenses low for first-timers.';
    if (transport === 'private') {
      tip =
        'Switching from a private cab to state buses or shared jeeps can reduce your transportation share significantly.';
    } else if (stay === 'guided') {
      tip =
        'Guided packages usually include tents, sleeping bags, and meals—double-check inclusions before renting extra gear.';
    } else if (safeTravellers >= 3) {
      tip =
        'Splitting local cab transfers and homestay rooms across 3+ travellers brings your per-person cost down.';
    }

    return {
      title: `${d.name}, ${d.state}`,
      metaBadge: `${safeTravellers} ${safeTravellers === 1 ? 'Traveller' : 'Travellers'} • ${safeDays} ${safeDays === 1 ? 'Day' : 'Days'}`,
      total,
      perPerson,
      cTransport,
      cStay,
      cFood,
      cPermits,
      cEquip,
      cMisc,
      pctT,
      pctS,
      pctF,
      pctO,
      tip,
    };
  }, [destId, travellers, days, transport, stay, food, selectedGearIds]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    trackFeatureEvent('budget_calculator_use', {
      destId,
      route: 'budget',
      detail: 'calculate',
      cooldownMs: 8000,
    });
    summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <main id="planner" className="flex-1">
      {/* Page Header */}
      <section className="bg-surface-container-low border-b border-outline-variant py-gutter-xl">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
          <div className="max-w-2xl flex flex-col gap-gutter-sm">
            <span className="font-body text-label-sm text-primary uppercase tracking-wider">
              TrailRail Planning Tool
            </span>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
              Adventure Doesn&apos;t Have to Be Expensive.
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Estimate your transport, stay, food, permits, and gear rentals before you leave home.
              All figures are illustrative planning estimates.
            </p>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Quick presets">
            <span className="font-body text-label-sm text-on-surface-variant mr-1">
              Quick presets:
            </span>
            {(
              [
                { key: 'student', label: 'Student Solo' },
                { key: 'friends', label: 'Weekend Friends (4)' },
                { key: 'guided', label: 'Guided First-Timer' },
              ] as const
            ).map((preset) => {
              const active = activePreset === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyPreset(preset.key)}
                  className={`px-3 py-1.5 rounded-full border font-body text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest border-outline-variant text-on-surface hover:border-primary'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Calculator Workspace */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Trip Configuration */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg"
          >
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-md">
              <h2 className="font-headline text-headline-md text-on-surface">Trip Details</h2>
              <button
                type="button"
                onClick={resetDefaults}
                className="font-body text-label-sm text-primary hover:underline cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Destination</span>
                <select
                  value={destId}
                  onChange={(e) => {
                    const nextId = e.target.value as DestinationId;
                    setDestId(nextId);
                    setActivePreset(null);
                  }}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  {DESTINATIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}, {d.state} (Recommended: {d.recommendedDaysLabel})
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
                  value={travellers}
                  onChange={(e) => {
                    setTravellers(Math.max(1, Number(e.target.value) || 1));
                    setActivePreset(null);
                  }}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Number of days</span>
                <input
                  type="number"
                  min={1}
                  max={21}
                  value={days}
                  onChange={(e) => {
                    setDays(Math.max(1, Number(e.target.value) || 1));
                    setActivePreset(null);
                  }}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">
                  Transportation preference
                </span>
                <select
                  value={transport}
                  onChange={(e) => {
                    setTransport(e.target.value as TransportMode);
                    setActivePreset(null);
                  }}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="bus">State Bus / Shared Jeep</option>
                  <option value="train">Overnight Train + Local Cab</option>
                  <option value="private">Private Cab</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Accommodation type</span>
                <select
                  value={stay}
                  onChange={(e) => {
                    setStay(e.target.value as StayType);
                    setActivePreset(null);
                  }}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="homestay">Homestay / Tea House</option>
                  <option value="camp">Shared Camp / Hostel Dorm</option>
                  <option value="guided">Guided Trek Package</option>
                </select>
              </label>

              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-lg text-on-surface">Food budget</span>
                <select
                  value={food}
                  onChange={(e) => {
                    setFood(e.target.value as FoodTier);
                    setActivePreset(null);
                  }}
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="budget">Local Dhabas &amp; Trail Meals (Budget)</option>
                  <option value="standard">Standard Meals &amp; Trail Snacks</option>
                  <option value="comfort">Cafes &amp; Extra Rations</option>
                </select>
              </label>
            </div>

            {/* Optional Equipment Rental */}
            <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-body text-label-lg text-on-surface">
                  Optional Local Gear Rentals (per person)
                </span>
                {stay === 'guided' && (
                  <span className="font-body text-label-sm text-primary">
                    Included in guided package (₹0)
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                {GEAR_RENTAL_OPTIONS.map((gear) => {
                  const checked = selectedGearIds.includes(gear.id);
                  return (
                    <label
                      key={gear.id}
                      className={`flex items-center gap-2 p-3 rounded-md bg-surface border border-outline-variant ${
                        stay === 'guided' ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={stay === 'guided'}
                        onChange={() => toggleGear(gear.id)}
                        className="w-4 h-4 rounded border-outline accent-primary focus:ring-primary cursor-pointer disabled:cursor-not-allowed"
                      />
                      <span className="font-body text-body-sm text-on-surface">{gear.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors duration-state-change font-body text-label-lg cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                calculate
              </span>
              <span>Calculate My Trip Budget</span>
            </button>
          </form>

          {/* Right: Breakdown & Insights */}
          <div ref={summaryRef} className="lg:col-span-6 flex flex-col gap-gutter-lg">
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-md">
                <div>
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Illustrative Planning Estimate
                  </span>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {calculation.title}
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-body text-label-sm tabular-nums whitespace-nowrap">
                  {calculation.metaBadge}
                </span>
              </div>

              {/* Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="rounded-md bg-primary text-on-primary p-gutter-lg flex flex-col gap-1">
                  <span className="font-body text-body-sm text-warm-cream">
                    Estimated Total Expenditure
                  </span>
                  <span className="font-mono text-headline-lg-mobile md:text-headline-lg text-on-primary tabular-nums">
                    {formatINR(calculation.total)}
                  </span>
                </div>
                <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col gap-1">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Per-Person Expenditure
                  </span>
                  <span className="font-mono text-headline-lg-mobile md:text-headline-lg text-on-surface tabular-nums">
                    {formatINR(calculation.perPerson)}
                  </span>
                </div>
              </div>

              {/* Visual Share Bar */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-sm text-on-surface-variant">
                  Cost Distribution
                </span>
                <div className="w-full h-3.5 rounded-full overflow-hidden bg-surface-container">
                  <svg
                    viewBox="0 0 100 14"
                    preserveAspectRatio="none"
                    className="w-full h-full block"
                    role="img"
                    aria-label={`Transport ${calculation.pctT}%, Accommodation ${calculation.pctS}%, Food ${calculation.pctF}%, Other ${calculation.pctO}%`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={calculation.pctT}
                      height={14}
                      className="fill-primary transition-all duration-state-change"
                    />
                    <rect
                      x={calculation.pctT}
                      y={0}
                      width={calculation.pctS}
                      height={14}
                      className="fill-secondary transition-all duration-state-change"
                    />
                    <rect
                      x={calculation.pctT + calculation.pctS}
                      y={0}
                      width={calculation.pctF}
                      height={14}
                      className="fill-primary-container transition-all duration-state-change"
                    />
                    <rect
                      x={calculation.pctT + calculation.pctS + calculation.pctF}
                      y={0}
                      width={calculation.pctO}
                      height={14}
                      className="fill-surface-container-high transition-all duration-state-change"
                    />
                  </svg>
                </div>
              </div>

              {/* 6-Category Breakdown */}
              <dl className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between py-2 border-b border-outline-variant/60">
                  <dt className="flex items-center gap-2 font-body text-body-md text-on-surface-variant">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                    <span>Transportation</span>
                  </dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatINR(calculation.cTransport)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-outline-variant/60">
                  <dt className="flex items-center gap-2 font-body text-body-md text-on-surface-variant">
                    <span className="w-2.5 h-2.5 rounded-full bg-secondary shrink-0" aria-hidden="true" />
                    <span>Accommodation</span>
                  </dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatINR(calculation.cStay)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-outline-variant/60">
                  <dt className="flex items-center gap-2 font-body text-body-md text-on-surface-variant">
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-primary-container shrink-0"
                      aria-hidden="true"
                    />
                    <span>Food</span>
                  </dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatINR(calculation.cFood)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-outline-variant/60">
                  <dt className="font-body text-body-md text-on-surface-variant pl-4">
                    Permits &amp; activities
                  </dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatINR(calculation.cPermits)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-outline-variant/60">
                  <dt className="font-body text-body-md text-on-surface-variant pl-4">Equipment</dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatINR(calculation.cEquip)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-outline-variant/60">
                  <dt className="font-body text-body-md text-on-surface-variant pl-4">
                    Miscellaneous
                  </dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatINR(calculation.cMisc)}
                  </dd>
                </div>
              </dl>

              {/* Recommendations */}
              <div className="rounded-md bg-surface-container p-gutter-md flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-primary text-xl mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  tips_and_updates
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-body text-label-lg text-on-surface">
                    Budget-Saving Recommendations
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {calculation.tip}
                  </p>
                </div>
              </div>
            </div>

            {/* Next Tool Link */}
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
              <div>
                <h3 className="font-headline text-title-md text-on-surface">
                  Ready to pack for this trip?
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Check off your essentials so you don&apos;t buy duplicate gear at the trailhead.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('checklist')}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span>Open Checklist</span>
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
