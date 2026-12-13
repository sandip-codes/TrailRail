import { FormEvent, useMemo, useState } from 'react';
import type { TrekChecklist, UserProfile } from '../data/accountStore';
import {
  CHECKLIST_CATEGORIES,
  CHECKLIST_TEMPLATES,
  DESTINATIONS,
  type ChecklistCategory,
  type ChecklistItem,
  type ChecklistTemplateKey,
  type DestinationId,
  type RouteName,
} from '../data/trailData';

interface ChecklistPageProps {
  currentUser: UserProfile | null;
  checklists: TrekChecklist[];
  activeChecklist: TrekChecklist;
  onSelectChecklist: (id: string) => void;
  onCreateDestChecklist: (destId: DestinationId, customTitle?: string, targetDate?: string) => void;
  onCreateCustomChecklist: (
    title: string,
    template: ChecklistTemplateKey | 'blank',
    targetDate: string,
    notes: string,
  ) => void;
  onUpdateChecklistMeta: (
    id: string,
    updates: Partial<Pick<TrekChecklist, 'title' | 'targetDate' | 'notes'>>,
  ) => void;
  onDuplicateChecklist: (id: string) => void;
  onDeleteChecklist: (id: string) => void;
  onApplyTemplate: (key: ChecklistTemplateKey) => void;
  onToggleItem: (id: number) => void;
  onAddItem: (
    name: string,
    category: Exclude<ChecklistCategory, 'All'>,
    quantity: number,
    notes: string,
  ) => void;
  onUpdateItem: (
    id: number,
    updates: Partial<Pick<ChecklistItem, 'name' | 'category' | 'quantity' | 'notes'>>,
  ) => void;
  onRemoveItem: (id: number) => void;
  onSetAllPacked: (packed: boolean) => void;
  onShareChecklist?: (checklist: TrekChecklist) => void;
  onNavigate: (route: RouteName) => void;
}

const GEAR_CATEGORIES = CHECKLIST_CATEGORIES.filter(
  (c): c is Exclude<ChecklistCategory, 'All'> => c !== 'All',
);

export function ChecklistPage({
  currentUser,
  checklists,
  activeChecklist,
  onSelectChecklist,
  onCreateDestChecklist,
  onCreateCustomChecklist,
  onUpdateChecklistMeta,
  onDuplicateChecklist,
  onDeleteChecklist,
  onApplyTemplate,
  onToggleItem,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  onSetAllPacked,
  onShareChecklist,
  onNavigate,
}: ChecklistPageProps) {
  const [activeCat, setActiveCat] = useState<ChecklistCategory>('All');
  const [missingOnly, setMissingOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Add item form
  const [customName, setCustomName] = useState('');
  const [customCat, setCustomCat] = useState<Exclude<ChecklistCategory, 'All'>>('Clothing');
  const [customQty, setCustomQty] = useState(1);
  const [customNotes, setCustomNotes] = useState('');

  // Inline item edit
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editCat, setEditCat] = useState<Exclude<ChecklistCategory, 'All'>>('Clothing');
  const [editQty, setEditQty] = useState(1);
  const [editNotes, setEditNotes] = useState('');

  // New trek checklist panel
  const [showNewList, setShowNewList] = useState(false);
  const [newMode, setNewMode] = useState<'destination' | 'custom'>('destination');
  const [newDestId, setNewDestId] = useState<DestinationId>('sandakphu');
  const [newTitle, setNewTitle] = useState('');
  const [newTemplate, setNewTemplate] = useState<ChecklistTemplateKey | 'blank'>('standard');
  const [newDate, setNewDate] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Edit active checklist title/date/notes
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDate, setMetaDate] = useState('');
  const [metaNotes, setMetaNotes] = useState('');
  const [confirmDeleteList, setConfirmDeleteList] = useState(false);

  const items = activeChecklist.items;
  const total = items.length;
  const packed = items.filter((i) => i.packed).length;
  const missing = total - packed;
  const pct = total === 0 ? 0 : Math.round((packed / total) * 100);
  const totalUnits = items.reduce((sum, i) => sum + (i.quantity ?? 1), 0);
  const packedUnits = items.reduce((sum, i) => sum + (i.packed ? (i.quantity ?? 1) : 0), 0);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCat !== 'All' && item.category !== activeCat) return false;
      if (missingOnly && item.packed) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, activeCat, missingOnly, searchQuery]);

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    const qty = Math.max(1, Math.min(99, Math.round(Number(customQty) || 1)));
    onAddItem(trimmed, customCat, qty, customNotes.trim());
    setCustomName('');
    setCustomQty(1);
    setCustomNotes('');
    if (activeCat !== 'All' && activeCat !== customCat) {
      setActiveCat(customCat);
    }
  };

  const handleNewListSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (newMode === 'destination') {
      onCreateDestChecklist(newDestId, newTitle.trim() || undefined, newDate.trim());
    } else {
      const trimmed = newTitle.trim();
      if (!trimmed) return;
      onCreateCustomChecklist(trimmed, newTemplate, newDate, newNotes);
    }
    setNewTitle('');
    setNewDate('');
    setNewNotes('');
    setShowNewList(false);
    setActiveCat('All');
    setSearchQuery('');
  };

  const startEditItem = (item: ChecklistItem) => {
    setEditingItemId(item.id);
    setEditName(item.name);
    setEditCat(item.category);
    setEditQty(item.quantity ?? 1);
    setEditNotes(item.notes ?? '');
  };

  const saveEditItem = (itemId: number) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    onUpdateItem(itemId, {
      name: trimmed,
      category: editCat,
      quantity: Math.max(1, Math.min(99, Math.round(Number(editQty) || 1))),
      notes: editNotes.trim(),
    });
    setEditingItemId(null);
  };

  const startEditMeta = () => {
    setMetaTitle(activeChecklist.title);
    setMetaDate(activeChecklist.targetDate);
    setMetaNotes(activeChecklist.notes);
    setEditingMeta(true);
  };

  const saveEditMeta = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = metaTitle.trim();
    if (!trimmed) return;
    onUpdateChecklistMeta(activeChecklist.id, {
      title: trimmed,
      targetDate: metaDate.trim(),
      notes: metaNotes.trim(),
    });
    setEditingMeta(false);
  };

  return (
    <main id="checklist-tool" className="flex-1">
      {/* Header Banner */}
      <section className="bg-surface-container-low border-b border-outline-variant py-gutter-xl">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg">
            <div className="max-w-2xl flex flex-col gap-gutter-sm">
              <span className="font-body text-label-sm text-primary uppercase tracking-wider">
                {currentUser
                  ? `${currentUser.displayName}'s Trek Gear Lists`
                  : 'TrailRail Gear Prep'}
              </span>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
                Pack Smart. Travel Light.
              </h1>
              <p className="font-body text-body-lg text-on-surface-variant text-pretty">
                Build a separate essential gear checklist for every trek, set item quantities, edit
                details anytime, and track what is still left to pack.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {onShareChecklist && (
                <button
                  type="button"
                  onClick={() => onShareChecklist(activeChecklist)}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    share
                  </span>
                  <span>Share My Checklist</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewList((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {showNewList ? 'close' : 'add'}
                </span>
                <span>{showNewList ? 'Close Form' : 'New Trek Checklist'}</span>
              </button>
              {!currentUser && (
                <button
                  type="button"
                  onClick={() => onNavigate('auth')}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-primary font-body text-label-lg whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    person
                  </span>
                  <span>Log In to Save to Account</span>
                </button>
              )}
            </div>
          </div>

          {/* Saved Per-Trek Checklist Switcher */}
          <div className="flex flex-col gap-2 pt-gutter-md border-t border-outline-variant">
            <span className="font-body text-label-sm text-on-surface-variant">
              Saved Trek Checklists ({checklists.length})
            </span>
            <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist" aria-label="Your trek checklists">
              {checklists.map((list) => {
                const isActive = list.id === activeChecklist.id;
                const listPacked = list.items.filter((i) => i.packed).length;
                return (
                  <button
                    key={list.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      onSelectChecklist(list.id);
                      setConfirmDeleteList(false);
                      setEditingMeta(false);
                      setEditingItemId(null);
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md border font-body text-label-sm transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                    }`}
                  >
                    <span className="font-medium">{list.title}</span>
                    <span
                      className={`font-mono tabular-nums px-1.5 py-0.5 rounded-sm text-[11px] ${
                        isActive
                          ? 'bg-on-primary/15 text-on-primary'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {listPacked}/{list.items.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Create New Trek Checklist Form */}
          {showNewList && (
            <form
              onSubmit={handleNewListSubmit}
              className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md"
            >
              <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewMode('destination')}
                  className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                    newMode === 'destination'
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-on-surface border-outline-variant'
                  }`}
                >
                  Start from Destination Guide
                </button>
                <button
                  type="button"
                  onClick={() => setNewMode('custom')}
                  className={`px-3 py-1.5 rounded-md font-body text-label-sm border cursor-pointer ${
                    newMode === 'custom'
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-on-surface border-outline-variant'
                  }`}
                >
                  Create Custom Trek
                </button>
              </div>

              {newMode === 'destination' ? (
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Destination
                  </span>
                  <select
                    value={newDestId}
                    onChange={(e) => setNewDestId(e.target.value as DestinationId)}
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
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
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Base Template
                  </span>
                  <select
                    value={newTemplate}
                    onChange={(e) =>
                      setNewTemplate(e.target.value as ChecklistTemplateKey | 'blank')
                    }
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
                  >
                    <option value="standard">
                      Standard Trek ({CHECKLIST_TEMPLATES.standard.length})
                    </option>
                    <option value="winter">
                      Winter Snow Trek ({CHECKLIST_TEMPLATES.winter.length})
                    </option>
                    <option value="weekend">
                      Weekend Camp ({CHECKLIST_TEMPLATES.weekend.length})
                    </option>
                    <option value="blank">Blank List (0 items)</option>
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-on-surface-variant">
                  Checklist Title {newMode === 'custom' ? '*' : '(optional)'}
                </span>
                <input
                  type="text"
                  required={newMode === 'custom'}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    newMode === 'destination' ? 'e.g. Sandakphu Nov Trip' : 'e.g. Brahmatal Trek'
                  }
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-on-surface-variant">
                  Trip Date (optional)
                </span>
                <input
                  type="text"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  placeholder="e.g. Nov 2026"
                  className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
                />
              </label>

              {newMode === 'custom' && (
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">Notes</span>
                  <input
                    type="text"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Weather or altitude note"
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3"
                  />
                </label>
              )}

              <div className="md:col-span-2 lg:col-span-4 flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowNewList(false)}
                  className="px-gutter-md py-2 rounded-md border border-outline-variant text-on-surface font-body text-label-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2 rounded-md bg-secondary text-on-secondary hover:opacity-90 font-body text-label-lg cursor-pointer"
                >
                  Create Checklist
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Main Checklist Workspace */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Sidebar: Active Trek Info, Progress & Add Custom Item */}
          <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
            {/* Active Checklist Progress Card */}
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              {editingMeta ? (
                <form onSubmit={saveEditMeta} className="flex flex-col gap-2 pb-2 border-b border-outline-variant">
                  <input
                    type="text"
                    required
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    placeholder="Trek name"
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                  />
                  <input
                    type="text"
                    value={metaDate}
                    onChange={(e) => setMetaDate(e.target.value)}
                    placeholder="Target date (e.g. Oct 2026)"
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                  />
                  <input
                    type="text"
                    value={metaNotes}
                    onChange={(e) => setMetaNotes(e.target.value)}
                    placeholder="Short note"
                    className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="px-2.5 py-1 rounded text-label-sm text-on-surface-variant cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded bg-primary text-on-primary text-label-sm cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-outline-variant">
                  <div className="min-w-0">
                    <h2 className="font-headline text-headline-sm text-on-surface truncate">
                      {activeChecklist.title}
                    </h2>
                    {(activeChecklist.targetDate || activeChecklist.notes) && (
                      <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                        {[activeChecklist.targetDate, activeChecklist.notes]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={startEditMeta}
                      aria-label="Rename or edit trek checklist details"
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        edit
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateChecklist(activeChecklist.id)}
                      aria-label="Duplicate this trek checklist"
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        content_copy
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  {packed}/{total} Items Packed
                </span>
                <span className="font-body text-label-sm px-2.5 py-1 rounded-md bg-secondary-container text-on-secondary-container tabular-nums whitespace-nowrap">
                  {missing} Remaining
                </span>
              </div>

              <div
                className="w-full h-3 rounded-full bg-surface-container overflow-hidden"
                role="progressbar"
                aria-label="Packing readiness progress"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <svg className="w-full h-full block" preserveAspectRatio="none" aria-hidden="true">
                  <rect
                    x="0"
                    y="0"
                    height="100%"
                    width={`${pct}%`}
                    rx="6"
                    className="fill-primary transition-all duration-state-change"
                  />
                </svg>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-title-md text-primary tabular-nums">{pct}% Ready</p>
                <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                  {packedUnits}/{totalUnits} total qty
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm pt-2 border-t border-outline-variant">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={missingOnly}
                    onChange={(e) => setMissingOnly(e.target.checked)}
                    className="w-4 h-4 rounded border-outline accent-primary focus:ring-primary cursor-pointer"
                  />
                  <span className="font-body text-body-sm text-on-surface">
                    Show remaining items only
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => onSetAllPacked(false)}
                  className="flex-1 px-3 py-2 rounded-md bg-surface-container-low border border-outline-variant font-body text-label-sm text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer"
                >
                  Uncheck All
                </button>
                <button
                  type="button"
                  onClick={() => onSetAllPacked(true)}
                  className="flex-1 px-3 py-2 rounded-md bg-primary text-on-primary font-body text-label-sm hover:bg-primary-container transition-colors whitespace-nowrap cursor-pointer"
                >
                  Mark All Packed
                </button>
              </div>

              {onShareChecklist && (
                <button
                  type="button"
                  onClick={() => onShareChecklist(activeChecklist)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-secondary-container text-on-secondary-container border border-secondary/30 hover:opacity-90 transition-opacity font-body text-label-lg whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    share
                  </span>
                  <span>Share My Checklist</span>
                </button>
              )}

              <div className="pt-2 border-t border-outline-variant flex flex-col gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-on-surface-variant">
                    Load base template into this list
                  </span>
                  <select
                    value={activeChecklist.templateKey}
                    onChange={(e) => {
                      onApplyTemplate(e.target.value as ChecklistTemplateKey);
                      setActiveCat('All');
                    }}
                    className="w-full rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                  >
                    <option value="standard">
                      Standard Himalayan Trek ({CHECKLIST_TEMPLATES.standard.length})
                    </option>
                    <option value="winter">
                      Winter Snow Trek ({CHECKLIST_TEMPLATES.winter.length})
                    </option>
                    <option value="weekend">
                      Weekend Ridge Camp ({CHECKLIST_TEMPLATES.weekend.length})
                    </option>
                  </select>
                </label>

                {checklists.length > 1 &&
                  (confirmDeleteList ? (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-body text-label-sm text-error">
                        Delete this checklist?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteChecklist(activeChecklist.id);
                            setConfirmDeleteList(false);
                          }}
                          className="px-2.5 py-1 rounded bg-error text-on-error text-label-sm cursor-pointer"
                        >
                          Yes, Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteList(false)}
                          className="px-2 py-1 text-label-sm text-on-surface-variant cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteList(true)}
                      className="self-start font-body text-label-sm text-on-surface-variant hover:text-error cursor-pointer"
                    >
                      Delete this trek checklist
                    </button>
                  ))}
              </div>
            </div>

            {/* Add Custom Gear Form */}
            <form
              onSubmit={handleAddSubmit}
              className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
            >
              <h2 className="font-body text-title-md text-on-surface">
                Add Gear to {activeChecklist.title}
              </h2>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-sm text-on-surface-variant">Item name *</span>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Merino wool socks, Microspikes"
                  className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary"
                />
              </label>

              <div className="grid grid-cols-3 gap-gutter-sm">
                <label className="col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-sm text-on-surface-variant">Category</span>
                  <select
                    value={customCat}
                    onChange={(e) =>
                      setCustomCat(e.target.value as Exclude<ChecklistCategory, 'All'>)
                    }
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-2.5 focus:outline-none focus:border-primary"
                  >
                    {GEAR_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-sm text-on-surface-variant">Qty</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={customQty}
                    onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
                    className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-2.5 tabular-nums focus:outline-none focus:border-primary"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-sm text-on-surface-variant">
                  Note (optional)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="e.g. Pack inside dry bag"
                  className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary"
                />
              </label>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded-md bg-secondary text-on-secondary hover:opacity-90 transition-opacity font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  add
                </span>
                <span>Add to Checklist</span>
              </button>
              <p className="font-body text-body-sm text-on-surface-variant">
                {currentUser
                  ? `Synced automatically to your TrailRail account (${currentUser.handle}).`
                  : 'Saved locally in this browser. Sign in with Google to sync across devices.'}
              </p>
            </form>
          </div>

          {/* Right: Search, Category Tabs & Editable Checklist Grid */}
          <div className="lg:col-span-8 rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
              <span className="font-body text-label-lg text-on-surface">
                Equipment ({filteredItems.length})
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter gear items..."
                aria-label="Filter gear items"
                className="w-full sm:w-64 rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-3 focus:outline-none focus:border-primary"
              />
            </div>

            <div
              className="flex flex-wrap items-center gap-gutter-xs"
              role="group"
              aria-label="Gear categories"
            >
              {CHECKLIST_CATEGORIES.map((cat) => {
                const selected = cat === activeCat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveCat(cat)}
                    className={`px-3 py-1.5 rounded-md text-label-sm font-body border transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {filteredItems.length > 0 ? (
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {filteredItems.map((item) => {
                  const qty = item.quantity ?? 1;
                  const isEditing = editingItemId === item.id;
                  return (
                    <li key={item.id}>
                      {isEditing ? (
                        <div className="p-3 rounded-md border border-primary bg-surface-container-low flex flex-col gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm py-1.5 px-2.5"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <select
                              value={editCat}
                              onChange={(e) =>
                                setEditCat(e.target.value as Exclude<ChecklistCategory, 'All'>)
                              }
                              className="col-span-2 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-label-sm py-1.5 px-2"
                            >
                              {GEAR_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={editQty}
                              onChange={(e) =>
                                setEditQty(Math.max(1, Number(e.target.value) || 1))
                              }
                              className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-label-sm py-1.5 px-2 tabular-nums"
                            />
                          </div>
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Optional note"
                            className="rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-label-sm py-1.5 px-2.5"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="px-2.5 py-1 text-label-sm text-on-surface-variant cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEditItem(item.id)}
                              className="px-3 py-1 rounded bg-primary text-on-primary text-label-sm cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`flex flex-col gap-2 p-3 rounded-md border transition-colors ${
                            item.packed
                              ? 'bg-surface-container-low/70 border-outline-variant'
                              : 'bg-surface-container-lowest border-secondary'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.packed}
                                onChange={() => onToggleItem(item.id)}
                                className="mt-0.5 w-4 h-4 rounded border-outline accent-primary focus:ring-primary shrink-0 cursor-pointer"
                              />
                              <span className="flex flex-col min-w-0">
                                <span
                                  className={`font-body text-body-sm break-words ${
                                    item.packed
                                      ? 'line-through text-on-surface-variant'
                                      : 'text-on-surface font-medium'
                                  }`}
                                >
                                  {item.name}
                                </span>
                                <span className="font-body text-label-sm text-on-surface-variant">
                                  {item.category}
                                </span>
                                {item.notes && (
                                  <span className="font-body text-label-sm text-on-surface-variant/85 italic mt-0.5">
                                    {item.notes}
                                  </span>
                                )}
                              </span>
                            </label>

                            <span
                              className={`text-label-sm shrink-0 ${
                                item.packed
                                  ? 'text-primary'
                                  : 'px-2 py-0.5 rounded-md bg-secondary-container text-on-secondary-container whitespace-nowrap'
                              }`}
                            >
                              {item.packed ? 'Packed' : 'Remaining'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pl-6 pt-1 border-t border-outline-variant/50">
                            <div className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface px-1 py-0.5">
                              <button
                                type="button"
                                disabled={qty <= 1}
                                onClick={() => onUpdateItem(item.id, { quantity: qty - 1 })}
                                aria-label={`Decrease quantity for ${item.name}`}
                                className="w-6 h-6 inline-flex items-center justify-center rounded text-on-surface hover:bg-surface-container disabled:opacity-35 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                  remove
                                </span>
                              </button>
                              <span className="font-mono text-label-sm text-on-surface tabular-nums min-w-[2.2rem] text-center">
                                ×{qty}
                              </span>
                              <button
                                type="button"
                                disabled={qty >= 99}
                                onClick={() => onUpdateItem(item.id, { quantity: qty + 1 })}
                                aria-label={`Increase quantity for ${item.name}`}
                                className="w-6 h-6 inline-flex items-center justify-center rounded text-on-surface hover:bg-surface-container disabled:opacity-35 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                  add
                                </span>
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditItem(item)}
                                aria-label={`Edit ${item.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-base" aria-hidden="true">
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(item.id)}
                                aria-label={`Remove ${item.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-on-surface-variant hover:text-error hover:bg-surface-container-low cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-base" aria-hidden="true">
                                  delete
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-md bg-surface-container-low p-gutter-xl text-center">
                <span
                  className="material-symbols-outlined text-3xl text-primary mb-2"
                  aria-hidden="true"
                >
                  task_alt
                </span>
                <p className="font-body text-title-md text-on-surface">
                  {items.length === 0
                    ? 'This trek checklist is empty'
                    : 'No items match your current filter'}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  {items.length === 0
                    ? 'Add essential gear using the form on the left or pick a starter template.'
                    : 'Clear search, switch categories, or turn off "Show remaining items only".'}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
