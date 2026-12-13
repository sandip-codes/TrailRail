import { useEffect, useMemo, useState } from 'react';
import { CHECKLIST_CATEGORIES, type ChecklistCategory } from '../data/trailData';
import {
  fetchPublicSharedChecklist,
  type SharedChecklistSnapshot,
} from '../services/sharedChecklistService';

interface SharedChecklistPageProps {
  shareId: string;
  onCreateOwnChecklist: () => void;
  onGoHome: () => void;
}

export function SharedChecklistPage({
  shareId,
  onCreateOwnChecklist,
  onGoHome,
}: SharedChecklistPageProps) {
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<SharedChecklistSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'packed' | 'pending'>('all');
  const [activeCategory, setActiveCategory] = useState<ChecklistCategory>('All');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchPublicSharedChecklist(shareId)
      .then((res) => {
        if (!cancelled) {
          setSnapshot(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load this shared checklist right now. Please check your internet connection.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  const categoriesSummary = useMemo(() => {
    if (!snapshot) return [];
    const grouped = new Map<string, { total: number; packed: number }>();
    for (const item of snapshot.items) {
      const entry = grouped.get(item.category) ?? { total: 0, packed: 0 };
      entry.total += 1;
      if (item.packed) entry.packed += 1;
      grouped.set(item.category, entry);
    }
    return CHECKLIST_CATEGORIES.filter((c) => c !== 'All' && grouped.has(c)).map((c) => ({
      category: c,
      ...(grouped.get(c) ?? { total: 0, packed: 0 }),
    }));
  }, [snapshot]);

  const filteredItems = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.items.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      if (statusFilter === 'packed' && !item.packed) return false;
      if (statusFilter === 'pending' && item.packed) return false;
      return true;
    });
  }, [snapshot, activeCategory, statusFilter]);

  if (loading) {
    return (
      <main className="flex-1 bg-surface py-section">
        <div className="max-w-4xl mx-auto px-gutter-md md:px-gutter-xl">
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-4xl text-primary animate-pulse" aria-hidden="true">
              backpack
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">
              Loading Shared Trek Checklist…
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Fetching read-only packing list from TrailRail.
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (error || !snapshot) {
    return (
      <main className="flex-1 bg-surface py-section">
        <div className="max-w-3xl mx-auto px-gutter-md md:px-gutter-xl">
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-4">
            <span className="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
              <span className="material-symbols-outlined text-3xl" aria-hidden="true">
                link_off
              </span>
            </span>
            <h1 className="font-headline text-headline-md text-on-surface">
              {error ? 'Could not load checklist' : 'Shared Checklist Unavailable'}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant max-w-lg">
              {error ??
                'This checklist link may have expired, been mistyped, or had public sharing turned off by its owner.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onCreateOwnChecklist}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  checklist
                </span>
                <span>Create Your Own Checklist on TrailRail</span>
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="px-4 py-2.5 rounded-md border border-outline-variant bg-surface text-on-surface hover:border-primary font-body text-label-lg cursor-pointer"
              >
                Explore TrailRail
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const sharedDateLabel = new Date(snapshot.sharedAtIso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const pendingCount = Math.max(0, snapshot.totalCount - snapshot.packedCount);

  return (
    <main className="flex-1 bg-surface">
      {/* Shared Checklist Hero Header */}
      <section className="bg-surface-container-low border-b border-outline-variant py-gutter-xl">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-on-primary font-body text-label-sm font-semibold">
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    visibility
                  </span>
                  View-Only Shared Checklist
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container-lowest border border-outline-variant font-body text-label-sm text-on-surface-variant">
                  Shared {sharedDateLabel}
                </span>
              </div>

              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
                {snapshot.title}
              </h1>

              {(snapshot.targetDate || snapshot.notes) && (
                <p className="font-body text-body-md text-on-surface-variant">
                  {[snapshot.targetDate ? `Trip Date: ${snapshot.targetDate}` : '', snapshot.notes]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onCreateOwnChecklist}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                add_task
              </span>
              <span>Create Your Own Checklist on TrailRail</span>
            </button>
          </div>

          {/* Completion Summary & Progress Card */}
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-3">
                <span className="font-headline text-headline-md text-primary tabular-nums">
                  {snapshot.completionPct}% Ready
                </span>
                <span className="font-mono text-body-sm text-on-surface tabular-nums">
                  {snapshot.packedCount} packed • {pendingCount} pending ({snapshot.totalCount} total)
                </span>
              </div>
              <span className="font-body text-label-sm text-on-surface-variant">
                Read-only snapshot
              </span>
            </div>

            <div
              className="w-full h-3 rounded-full bg-surface-container overflow-hidden"
              role="progressbar"
              aria-label="Checklist completion percentage"
              aria-valuenow={snapshot.completionPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <svg className="w-full h-full block" preserveAspectRatio="none" aria-hidden="true">
                <rect
                  x="0"
                  y="0"
                  height="100%"
                  width={`${snapshot.completionPct}%`}
                  rx="6"
                  className="fill-primary"
                />
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* Checklist Categories & Read-Only Items */}
      <section className="max-w-5xl mx-auto px-gutter-md md:px-gutter-xl py-section flex flex-col gap-gutter-lg">
        {/* Category Overview */}
        {categoriesSummary.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {categoriesSummary.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() =>
                  setActiveCategory((prev) =>
                    prev === cat.category ? 'All' : (cat.category as ChecklistCategory),
                  )
                }
                className={`rounded-md border p-3 text-left transition-colors cursor-pointer ${
                  activeCategory === cat.category
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface hover:border-primary'
                }`}
              >
                <span className="font-body text-label-lg block truncate">{cat.category}</span>
                <span
                  className={`font-mono text-label-sm tabular-nums ${
                    activeCategory === cat.category ? 'opacity-90' : 'text-on-surface-variant'
                  }`}
                >
                  {cat.packed}/{cat.total} packed
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Filter Controls */}
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter shared items by status">
              {(
                [
                  { id: 'all', label: `All (${snapshot.totalCount})` },
                  { id: 'packed', label: `Completed (${snapshot.packedCount})` },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-on-surface border-outline-variant hover:border-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setActiveCategory('All')}
                className="font-body text-label-sm text-primary hover:underline cursor-pointer"
              >
                Showing {activeCategory} • Show All Categories
              </button>
            )}
          </div>

          {filteredItems.length > 0 ? (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {filteredItems.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-md border ${
                    item.packed
                      ? 'bg-surface-container-low/75 border-outline-variant'
                      : 'bg-surface-container-lowest border-secondary'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        item.packed
                          ? 'bg-primary text-on-primary'
                          : 'border-2 border-secondary text-secondary'
                      }`}
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        {item.packed ? 'check' : 'schedule'}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`font-body text-body-sm break-words ${
                          item.packed
                            ? 'line-through text-on-surface-variant'
                            : 'text-on-surface font-medium'
                        }`}
                      >
                        {item.name}
                        {(item.quantity ?? 1) > 1 ? ` (×${item.quantity})` : ''}
                      </p>
                      <p className="font-body text-label-sm text-on-surface-variant">
                        {item.category}
                      </p>
                      {item.notes && (
                        <p className="font-body text-label-sm text-on-surface-variant/85 italic mt-0.5">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`font-body text-label-sm px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap ${
                      item.packed
                        ? 'bg-primary/12 text-primary'
                        : 'bg-secondary-container text-on-secondary-container'
                    }`}
                  >
                    {item.packed ? 'Completed' : 'Pending'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-8 text-center text-body-md text-on-surface-variant">
              No items match this filter.
            </div>
          )}
        </div>

        {/* Bottom Conversion CTA Card */}
        <div className="rounded-lg bg-primary text-on-primary p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-sm">
              Planning your own Himalayan trek?
            </h2>
            <p className="font-body text-body-md opacity-90 mt-0.5">
              Build your personalised gear checklist, study terrain maps, and check live mountain weather on TrailRail.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateOwnChecklist}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              hiking
            </span>
            <span>Create Your Own Checklist on TrailRail</span>
          </button>
        </div>
      </section>
    </main>
  );
}
