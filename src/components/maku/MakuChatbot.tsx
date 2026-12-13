import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { BucketListItem, DashboardTab, TrekChecklist } from '../../data/accountStore';
import { DESTINATIONS_BY_ID, type DestinationId, type RouteName } from '../../data/trailData';
import type { TrailMapRecord } from '../../data/trailMapsData';
import type { CloudUserProfile } from '../../services/firestoreService';
import { trackFeatureEvent } from '../../services/analyticsService';
import { MakuMascot } from './MakuMascot';

export interface MakuActionLink {
  label: string;
  action: 'destination' | 'trail-map' | 'checklist' | 'budget' | 'community' | 'dashboard' | 'profile';
  destId?: string;
  dashboardTab?: 'overview' | 'bucket-list' | 'checklists' | 'my-posts' | 'profile';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  actionLinks?: MakuActionLink[];
  followUpSuggestions?: string[];
  error?: boolean;
}

interface MakuChatbotProps {
  firebaseUser: FirebaseUser | null;
  currentUser: CloudUserProfile | null;
  route: RouteName;
  activeDestId: DestinationId;
  activeCustomRoute: TrailMapRecord | null;
  bucketList: BucketListItem[];
  checklists: TrekChecklist[];
  publishedPostCount: number;
  onSelectDestination: (destId: DestinationId) => void;
  onOpenTrailMap: (destId: DestinationId) => void;
  onOpenChecklist: (destId?: DestinationId) => void;
  onOpenBudget: (destId?: DestinationId) => void;
  onOpenDashboard: (tab?: DashboardTab) => void;
  onNavigate: (route: RouteName, sectionId?: string) => void;
  onOpenAuth: () => void;
}

const WELCOME_DISMISSED_KEY = 'trailrail_maku_welcome_dismissed_v1';
const CHAT_STORAGE_PREFIX = 'trailrail_maku_chat_v1_';

function isValidDestinationId(val?: string): val is DestinationId {
  return Boolean(val && Object.prototype.hasOwnProperty.call(DESTINATIONS_BY_ID, val));
}

function getActionIcon(action: MakuActionLink['action']): string {
  switch (action) {
    case 'trail-map':
      return 'map';
    case 'destination':
      return 'landscape';
    case 'checklist':
      return 'checklist';
    case 'budget':
      return 'calculate';
    case 'community':
      return 'forum';
    case 'dashboard':
      return 'dashboard';
    case 'profile':
      return 'person';
    default:
      return 'arrow_forward';
  }
}

function renderBoldSegments(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${idx}`}>{part}</span>;
  });
}

function renderFormattedReply(text: string): ReactNode {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let bulletBuffer: string[] = [];
  let orderedBuffer: string[] = [];

  const flushBullets = (keyIdx: number) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyIdx}`} className="my-1.5 space-y-1 pl-4 list-disc marker:text-secondary">
        {bulletBuffer.map((item, idx) => (
          <li key={`li-${keyIdx}-${idx}`} className="leading-relaxed">
            {renderBoldSegments(item, `ul-${keyIdx}-${idx}`)}
          </li>
        ))}
      </ul>,
    );
    bulletBuffer = [];
  };

  const flushOrdered = (keyIdx: number) => {
    if (orderedBuffer.length === 0) return;
    blocks.push(
      <ol key={`ol-${keyIdx}`} className="my-1.5 space-y-1 pl-4 list-decimal marker:text-secondary marker:font-semibold">
        {orderedBuffer.map((item, idx) => (
          <li key={`oli-${keyIdx}-${idx}`} className="leading-relaxed">
            {renderBoldSegments(item, `ol-${keyIdx}-${idx}`)}
          </li>
        ))}
      </ol>,
    );
    orderedBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets(idx);
      flushOrdered(idx);
      return;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      flushOrdered(idx);
      bulletBuffer.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      flushBullets(idx);
      orderedBuffer.push(orderedMatch[1]);
      return;
    }

    flushBullets(idx);
    flushOrdered(idx);

    const cleanHeading = trimmed.replace(/^#{1,3}\s+/, '');
    blocks.push(
      <p key={`p-${idx}`} className={blocks.length > 0 ? 'mt-2 leading-relaxed' : 'leading-relaxed'}>
        {renderBoldSegments(cleanHeading, `p-${idx}`)}
      </p>,
    );
  });

  flushBullets(lines.length + 1);
  flushOrdered(lines.length + 2);

  return blocks.length > 0 ? blocks : <p>{text}</p>;
}

export function MakuChatbot({
  firebaseUser,
  currentUser,
  route,
  activeDestId,
  activeCustomRoute,
  bucketList,
  checklists,
  publishedPostCount,
  onSelectDestination,
  onOpenTrailMap,
  onOpenChecklist,
  onOpenBudget,
  onOpenDashboard,
  onNavigate,
  onOpenAuth,
}: MakuChatbotProps) {
  const storageKey = `${CHAT_STORAGE_PREFIX}${currentUser?.id ?? 'guest'}`;

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showWelcomeBubble, setShowWelcomeBubble] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage access errors
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Switch session conversation gracefully when user signs in/out
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed)) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage read errors
    }
    setMessages([]);
  }, [storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageKey]);

  // Occasional friendly welcome bubble for visitors who haven't dismissed or opened MAKU yet
  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed || isOpen || isMinimized || messages.length > 0) {
      setShowWelcomeBubble(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowWelcomeBubble(true);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [isOpen, isMinimized, messages.length]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen, isMinimized]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      const focusTimer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(focusTimer);
    }
  }, [isOpen, isMinimized]);

  const dismissWelcomeBubble = useCallback(() => {
    setShowWelcomeBubble(false);
    try {
      sessionStorage.setItem(WELCOME_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openChat = useCallback(() => {
    dismissWelcomeBubble();
    setIsOpen(true);
    setIsMinimized(false);
  }, [dismissWelcomeBubble]);

  const activeDestName = useMemo(() => {
    if (route === 'destination') {
      if (activeCustomRoute?.name) return activeCustomRoute.name;
      return DESTINATIONS_BY_ID[activeDestId]?.name ?? null;
    }
    return null;
  }, [route, activeDestId, activeCustomRoute]);

  const suggestedStarters = useMemo(() => {
    const base: string[] = [];
    if (activeDestName) {
      base.push(`Tell me checkpoints & safety tips for ${activeDestName}`);
    }
    if (currentUser) {
      base.push('What is missing from my packing checklist?');
      if (bucketList.length > 0) {
        base.push('Which trek from my bucket list fits next?');
      }
    }
    base.push(
      'Recommend a beginner-friendly trek',
      'Compare Sandakphu and Kedarkantha',
      'What gear do I need for Hampta Pass?',
      'Explain the Goechala route and checkpoints',
      'How do I download offline trail maps?',
      'Estimate my trip budget for Triund',
    );
    return base.slice(0, 6);
  }, [activeDestName, currentUser, bucketList.length]);

  const buildAccountPayload = useCallback(() => {
    if (!currentUser) return undefined;
    const locationParts = currentUser.privacy.showLocation
      ? [currentUser.city, currentUser.state, currentUser.country].filter(Boolean)
      : [];
    return {
      uid: currentUser.id,
      displayName: currentUser.displayName,
      locationLabel: locationParts.join(', '),
      bucketList: bucketList.slice(0, 20).map((b) => ({
        name: b.name,
        location: b.location,
        category: b.category,
        difficulty: b.difficulty,
        status: b.status,
        targetDate: b.targetDate,
      })),
      checklists: checklists.slice(0, 12).map((list) => {
        const missingItems = list.items.filter((i) => !i.packed).map((i) => i.name);
        return {
          title: list.title,
          destId: list.destId,
          targetDate: list.targetDate,
          packedCount: list.items.filter((i) => i.packed).length,
          totalCount: list.items.length,
          missingItems: missingItems.slice(0, 20),
        };
      }),
      publishedPostCount,
    };
  }, [currentUser, bucketList, checklists, publishedPostCount]);

  const sendMessage = useCallback(
    async (rawText: string, retryExistingError = false) => {
      const trimmed = rawText.trim();
      if (!trimmed || isLoading) return;

      setLastFailedPrompt(null);
      const baseHistory = retryExistingError
        ? messages.filter((m) => !m.error)
        : [
            ...messages.filter((m) => !m.error),
            {
              id: `u-${Date.now()}`,
              role: 'user' as const,
              text: trimmed,
            },
          ];

      if (!retryExistingError) {
        setMessages(baseHistory);
        setInput('');
      } else {
        setMessages(baseHistory);
      }

      setIsLoading(true);
      trackFeatureEvent('maku_interaction', {
        destId: activeDestId,
        route,
        cooldownMs: 10_000,
      });
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (firebaseUser) {
          try {
            const idToken = await firebaseUser.getIdToken();
            if (idToken) {
              headers.Authorization = `Bearer ${idToken}`;
            }
          } catch {
            // Proceed without token if refresh transiently fails; server degrades safely to guest context
          }
        }

        const resp = await fetch('/api/maku/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            messages: baseHistory.map((m) => ({ role: m.role, text: m.text })),
            pageContext: {
              route,
              activeDestId,
              activeCustomRoute: activeCustomRoute
                ? {
                    name: activeCustomRoute.name,
                    state: activeCustomRoute.state,
                    difficulty: activeCustomRoute.difficulty,
                    typicalDuration: activeCustomRoute.typicalDuration,
                    documentedDistanceKm: activeCustomRoute.documentedDistanceKm,
                    maxElevationM: activeCustomRoute.maxElevationM,
                    lastVerifiedDate: activeCustomRoute.lastVerifiedDate,
                    overview: activeCustomRoute.overview,
                  }
                : null,
            },
            accountContext: buildAccountPayload(),
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          reply?: string;
          actionLinks?: MakuActionLink[];
          followUpSuggestions?: string[];
          error?: string;
        };

        if (!resp.ok || !payload.reply) {
          throw new Error(
            payload.error || 'MAKU could not reply right now. Please try again in a moment.',
          );
        }

        const replyMsg: ChatMessage = {
          id: `m-${Date.now()}`,
          role: 'model',
          text: payload.reply,
          actionLinks: Array.isArray(payload.actionLinks) ? payload.actionLinks : [],
          followUpSuggestions: Array.isArray(payload.followUpSuggestions)
            ? payload.followUpSuggestions
            : [],
        };
        setMessages((prev) => [...prev.filter((m) => !m.error), replyMsg]);
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'MAKU lost trail signal for a moment. Please try again.';
        setLastFailedPrompt(trimmed);
        setMessages((prev) => [
          ...prev.filter((m) => !m.error),
          {
            id: `err-${Date.now()}`,
            role: 'model',
            text: errMsg,
            error: true,
          },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [
      isLoading,
      messages,
      firebaseUser,
      route,
      activeDestId,
      activeCustomRoute,
      buildAccountPayload,
    ],
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    } else if (e.key === 'Escape') {
      setIsMinimized(true);
      setIsOpen(false);
    }
  };

  const handleActionLinkClick = (link: MakuActionLink) => {
    if (link.action === 'destination' && isValidDestinationId(link.destId)) {
      onSelectDestination(link.destId);
    } else if (link.action === 'trail-map' && isValidDestinationId(link.destId)) {
      onOpenTrailMap(link.destId);
    } else if (link.action === 'checklist') {
      onOpenChecklist(isValidDestinationId(link.destId) ? link.destId : undefined);
    } else if (link.action === 'budget') {
      onOpenBudget(isValidDestinationId(link.destId) ? link.destId : undefined);
    } else if (link.action === 'community') {
      onNavigate('community');
    } else if (link.action === 'dashboard') {
      onOpenDashboard(link.dashboardTab ?? 'overview');
    } else if (link.action === 'profile') {
      onNavigate('profile');
    }
  };

  const handleResetChat = () => {
    setMessages([]);
    setLastFailedPrompt(null);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
  };

  const lastModelMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'model' && !messages[i].error) return messages[i];
    }
    return null;
  }, [messages]);

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end gap-2.5 pointer-events-none">
      {/* Chat Window */}
      {isOpen && !isMinimized && (
        <section
          role="dialog"
          aria-label="MAKU — TrailRail AI Trek Companion"
          aria-modal="false"
          className="pointer-events-auto w-[calc(100vw-2rem)] sm:w-[404px] h-[min(76vh,600px)] flex flex-col rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 px-4 py-3 bg-primary text-on-primary border-b border-black/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <MakuMascot size={38} withBadgeRing className="shrink-0 drop-shadow-sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-headline text-title-md font-bold tracking-tight text-on-primary leading-tight">
                    MAKU
                  </h2>
                  {currentUser && (
                    <span className="px-1.5 py-0.5 rounded bg-secondary text-on-secondary font-label text-[10px] font-bold uppercase tracking-wider">
                      Synced
                    </span>
                  )}
                </div>
                <p className="font-body text-[11px] text-on-primary/85 truncate">
                  {activeDestName
                    ? `TrailRail Companion • ${activeDestName}`
                    : 'Your TrailRail Trekking Companion'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="Start a new chat"
                  aria-label="Start a new chat"
                  className="p-1.5 rounded-md text-on-primary/85 hover:text-on-primary hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    refresh
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsMinimized(true);
                  setIsOpen(false);
                }}
                title="Minimise MAKU"
                aria-label="Minimise MAKU chat"
                className="p-1.5 rounded-md text-on-primary/85 hover:text-on-primary hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  remove
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsMinimized(false);
                }}
                title="Close MAKU"
                aria-label="Close MAKU chat"
                className="p-1.5 rounded-md text-on-primary/85 hover:text-on-primary hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </header>

          {/* Messages & Suggested Starters */}
          <div
            className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3 bg-surface"
            aria-live="polite"
          >
            {messages.length === 0 ? (
              <div className="space-y-3">
                {/* Intro card */}
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <MakuMascot size={32} className="shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-body text-body-sm text-on-surface font-medium">
                        {currentUser
                          ? `Hey ${currentUser.displayName.split(' ')[0]}! Ready to plan your next ridge walk or check your gear?`
                          : 'Hey adventurer! I am MAKU, your TrailRail trekking companion.'}
                      </p>
                      <p className="font-body text-[12px] text-on-surface-variant leading-relaxed">
                        Ask me about Indian trekking routes, elevation &amp; checkpoints, offline GPX &amp; PDF trail maps, packing gear, trip budgets, or mountain safety.
                      </p>
                    </div>
                  </div>

                  {!currentUser && (
                    <div className="pt-1 flex items-center justify-between gap-2 border-t border-outline-variant/60">
                      <span className="font-body text-[11px] text-on-surface-variant">
                        Want tips tailored to your bucket list &amp; gear?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMinimized(true);
                          setIsOpen(false);
                          onOpenAuth();
                        }}
                        className="shrink-0 px-2.5 py-1 rounded-md bg-secondary text-on-secondary font-label text-[11px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Sign In
                      </button>
                    </div>
                  )}
                </div>

                {/* Conversation starters */}
                <div className="space-y-1.5">
                  <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant px-0.5">
                    Try asking MAKU
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {suggestedStarters.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest hover:border-secondary hover:bg-secondary-container/40 text-on-surface font-body text-[13px] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span>{prompt}</span>
                        <span
                          className="material-symbols-outlined text-[16px] text-secondary shrink-0"
                          aria-hidden="true"
                        >
                          north_east
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'model' && (
                    <MakuMascot size={26} className="shrink-0 mt-1" />
                  )}

                  <div className={`max-w-[85%] space-y-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={
                        msg.role === 'user'
                          ? 'rounded-xl rounded-br-sm px-3.5 py-2.5 bg-primary text-on-primary font-body text-[13.5px] leading-relaxed shadow-sm'
                          : msg.error
                            ? 'rounded-xl rounded-bl-sm px-3.5 py-2.5 border border-error/40 bg-error/10 text-error font-body text-[13px] leading-relaxed'
                            : 'rounded-xl rounded-bl-sm px-3.5 py-2.5 border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-[13.5px] shadow-sm'
                      }
                    >
                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <div>{renderFormattedReply(msg.text)}</div>
                      )}

                      {msg.error && lastFailedPrompt && (
                        <button
                          type="button"
                          onClick={() => void sendMessage(lastFailedPrompt, true)}
                          className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-error text-on-error font-label text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            refresh
                          </span>
                          Retry
                        </button>
                      )}
                    </div>

                    {/* Verified in-app navigation links */}
                    {msg.actionLinks && msg.actionLinks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.actionLinks.map((link, idx) => (
                          <button
                            key={`${msg.id}-act-${idx}`}
                            type="button"
                            onClick={() => handleActionLinkClick(link)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-secondary/60 bg-secondary-container/70 text-on-secondary-container hover:bg-secondary hover:text-on-secondary font-label text-[11.5px] font-semibold transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              {getActionIcon(link.action)}
                            </span>
                            <span>{link.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {/* Typing indicator */}
            {isLoading && (
              <div className="flex items-start gap-2">
                <MakuMascot size={26} className="shrink-0 mt-1" />
                <div className="rounded-xl rounded-bl-sm px-3.5 py-2.5 border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-body text-[13px] flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-secondary animate-bounce" />
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full bg-secondary animate-bounce"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full bg-secondary animate-bounce"
                    style={{ animationDelay: '300ms' }}
                  />
                  <span className="ml-1 text-[12px]">Checking trail notes...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick follow-up suggestions */}
          {!isLoading && lastModelMsg?.followUpSuggestions && lastModelMsg.followUpSuggestions.length > 0 && (
            <div className="px-3 py-1.5 border-t border-outline-variant/60 bg-surface-container-low/70 flex gap-1.5 overflow-x-auto shrink-0">
              {lastModelMsg.followUpSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendMessage(s)}
                  className="shrink-0 px-2.5 py-1 rounded-md border border-outline-variant bg-surface-container-lowest hover:border-secondary text-on-surface font-body text-[11.5px] transition-colors cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input composer */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-outline-variant bg-surface-container-lowest shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about routes, gear, maps, budget..."
                aria-label="Message MAKU"
                maxLength={1200}
                className="flex-1 resize-none rounded-lg border border-outline-variant bg-surface px-3 py-2 font-body text-[13.5px] text-on-surface placeholder:text-on-surface-variant/75 focus:outline-none focus:border-primary max-h-24"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label="Send message to MAKU"
                className="shrink-0 h-9 w-9 rounded-lg bg-primary text-on-primary hover:bg-primary-container disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  send
                </span>
              </button>
            </div>
            <p className="mt-1 px-0.5 font-body text-[10.5px] text-on-surface-variant">
              Always double-check local weather &amp; forest advisories before heading out.
            </p>
          </form>
        </section>
      )}

      {/* Welcome Prompt Bubble + Floating Launcher */}
      {(!isOpen || isMinimized) && (
        <div className="flex items-end gap-2.5 pointer-events-none">
          {showWelcomeBubble && (
            <div
              role="status"
              className="pointer-events-auto max-w-[235px] sm:max-w-[260px] rounded-xl border border-secondary/60 bg-surface-container-lowest text-on-surface shadow-lg px-3.5 py-2.5 flex items-start gap-2"
            >
              <button
                type="button"
                onClick={openChat}
                className="text-left font-body text-[12.5px] leading-snug text-on-surface hover:text-primary transition-colors cursor-pointer"
              >
                <span className="font-semibold text-secondary">MAKU: </span>
                Hey adventurer! Need help planning your next trek?
              </button>
              <button
                type="button"
                onClick={dismissWelcomeBubble}
                aria-label="Dismiss MAKU greeting"
                className="shrink-0 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={openChat}
            aria-label={isMinimized ? 'Resume chat with MAKU' : 'Open MAKU Trek Assistant'}
            className="pointer-events-auto group relative flex items-center gap-2 rounded-full border-2 border-secondary bg-primary text-on-primary pl-1.5 pr-3.5 py-1.5 shadow-xl hover:bg-primary-container transition-all duration-200 cursor-pointer"
          >
            <MakuMascot size={40} withBadgeRing />
            <div className="text-left leading-tight">
              <span className="block font-headline text-[13px] font-bold tracking-wide">
                Ask MAKU
              </span>
              <span className="block font-body text-[10.5px] text-on-primary/85">
                {isMinimized && messages.length > 0 ? 'Resume chat' : 'Trek buddy'}
              </span>
            </div>
            {isMinimized && messages.length > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-secondary border-2 border-surface"
              />
            )}
          </button>
        </div>
      )}
    </div>
  );
}
