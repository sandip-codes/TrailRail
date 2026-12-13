import { useEffect, useMemo, useState } from 'react';
import type { TrekChecklist, UserProfile } from '../../data/accountStore';
import { trackFeatureEvent } from '../../services/analyticsService';
import {
  buildAutomaticShareMessage,
  buildSharedChecklistUrl,
  getExistingShareForChecklist,
  getWebsiteHomepageUrl,
  publishSharedChecklist,
  revokeSharedChecklist,
  updateSharedChecklistSnapshot,
  type SharedChecklistSnapshot,
} from '../../services/sharedChecklistService';
import {
  downloadChecklistImage,
  generateChecklistCardBlob,
} from '../../utils/checklistImageExport';

interface ShareChecklistModalProps {
  checklist: TrekChecklist;
  currentUser: UserProfile | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onPreviewSharedLink?: (shareId: string) => void;
}

export function ShareChecklistModal({
  checklist,
  currentUser,
  onClose,
  onRequireAuth,
  onPreviewSharedLink,
}: ShareChecklistModalProps) {
  const [loadingExisting, setLoadingExisting] = useState(Boolean(currentUser));
  const [activeShare, setActiveShare] = useState<SharedChecklistSnapshot | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const total = checklist.items.length;
  const packed = checklist.items.filter((i) => i.packed).length;
  const pct = total === 0 ? 0 : Math.round((packed / total) * 100);
  const categoryCount = useMemo(
    () => new Set(checklist.items.map((i) => i.category)).size,
    [checklist.items],
  );

  const homeUrl = getWebsiteHomepageUrl();
  const shareUrl = activeShare ? buildSharedChecklistUrl(activeShare.shareId) : '';
  const shareMessage = useMemo(() => {
    if (!shareUrl) return '';
    return buildAutomaticShareMessage(checklist.title, pct, shareUrl, homeUrl);
  }, [checklist.title, pct, shareUrl, homeUrl]);

  const supportsWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!currentUser) {
      setLoadingExisting(false);
      setActiveShare(null);
      return;
    }
    let cancelled = false;
    setLoadingExisting(true);
    setErrorMsg(null);
    void getExistingShareForChecklist(currentUser.id, checklist.id)
      .then((found) => {
        if (!cancelled) {
          setActiveShare(found && found.isActive ? found : null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setActiveShare(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingExisting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser, checklist.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePublishShare = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBusyAction('publish');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const created = await publishSharedChecklist(currentUser.id, checklist);
      setActiveShare(created);
      setStatusMsg('Your view-only share link is live and ready to share.');
      trackFeatureEvent('checklist_interaction', {
        route: 'checklist',
        detail: 'share_publish',
        cooldownMs: 3000,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate share link right now. Please try again.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncLatest = async () => {
    if (!activeShare) return;
    setBusyAction('sync');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await updateSharedChecklistSnapshot(activeShare.shareId, checklist);
      setActiveShare(updated);
      setStatusMsg('Latest checklist items and progress synced to your shared link.');
    } catch {
      setErrorMsg('Could not sync updates right now. Please check your connection.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeShare = async () => {
    if (!activeShare) return;
    setBusyAction('revoke');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await revokeSharedChecklist(activeShare.shareId);
      setActiveShare(null);
      setConfirmRevoke(false);
      setStatusMsg('Sharing stopped. The previous public link has been permanently disabled.');
      trackFeatureEvent('checklist_interaction', {
        route: 'checklist',
        detail: 'share_revoke',
        cooldownMs: 3000,
      });
    } catch {
      setErrorMsg('Unable to disable the shared link right now. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  const copyText = async (text: string, label: string) => {
    setErrorMsg(null);
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(label);
    } catch {
      setErrorMsg('Could not copy automatically. Please copy the text directly.');
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl || !supportsWebShare) return;
    setErrorMsg(null);
    try {
      await navigator.share({
        title: `${checklist.title} — TrailRail Trek Checklist`,
        text: shareMessage,
        url: shareUrl,
      });
      setStatusMsg('Shared using your device share menu.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      await copyText(shareMessage, 'Share message copied to clipboard.');
    }
  };

  const handleDownloadImage = async () => {
    setBusyAction('image');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const filename = await downloadChecklistImage(checklist);
      setStatusMsg(`Checklist card downloaded (${filename}). Ready to post on Stories!`);
      trackFeatureEvent('checklist_interaction', {
        route: 'checklist',
        detail: 'share_image_download',
        cooldownMs: 3000,
      });
    } catch {
      setErrorMsg('Could not generate checklist image right now.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeImageShare = async () => {
    setBusyAction('share-image');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { blob, filename } = await generateChecklistCardBlob(checklist);
      const file = new File([blob], filename, { type: 'image/png' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${checklist.title} — TrailRail Checklist`,
          text: shareMessage || `Discover TrailRail: ${homeUrl}`,
        });
        setStatusMsg('Checklist image opened in device share menu.');
        return;
      }
      await downloadChecklistImage(checklist);
      setStatusMsg('Checklist card downloaded! Upload it to Instagram or Facebook Stories.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      await handleDownloadImage();
    } finally {
      setBusyAction(null);
    }
  };

  const encodedMessage = encodeURIComponent(shareMessage);
  const encodedUrl = encodeURIComponent(shareUrl);
  const telegramShortText = encodeURIComponent(
    `Getting ready for my next adventure! Check out my "${checklist.title}" trekking checklist (${pct}% ready) on TrailRail.\n\nDiscover TrailRail: ${homeUrl}`,
  );
  const gmailSubject = encodeURIComponent(`My Trekking Checklist: ${checklist.title} | TrailRail`);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-checklist-title"
      className="fixed inset-0 z-[95] bg-deep-charcoal/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-lg bg-surface-container-lowest border border-outline-variant shadow-xl my-auto overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-primary text-on-primary">
          <div className="min-w-0">
            <p className="font-body text-label-sm uppercase tracking-wider opacity-85">
              Share My Trek Checklist
            </p>
            <h2 id="share-checklist-title" className="font-headline text-headline-sm truncate">
              {checklist.title}
            </h2>
            <p className="font-body text-body-sm opacity-90 mt-0.5">
              {packed}/{total} items packed ({pct}%) • {categoryCount} categories
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-8 h-8 rounded-md bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
          {statusMsg && (
            <div
              role="status"
              className="rounded-md border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-body-sm text-on-surface flex items-center justify-between gap-2"
            >
              <span>{statusMsg}</span>
              <button
                type="button"
                onClick={() => setStatusMsg(null)}
                className="text-label-sm text-primary hover:underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-error/40 bg-error/10 px-3.5 py-2.5 text-body-sm text-error"
            >
              {errorMsg}
            </div>
          )}

          {/* Section 1: Public View-Only Share Link Controls */}
          {loadingExisting ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
              Checking sharing status for this checklist…
            </div>
          ) : !currentUser ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-primary text-xl shrink-0" aria-hidden="true">
                  lock
                </span>
                <div>
                  <h3 className="font-headline text-title-md text-on-surface">
                    Sign in to publish a live shareable link
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    Signing in generates a unique view-only link ({`${homeUrl}/shared-checklist/...`})
                    that anyone without a TrailRail account can open, and lets you revoke or update it anytime.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    login
                  </span>
                  <span>Sign In to Generate Share Link</span>
                </button>
              </div>
            </div>
          ) : !activeShare ? (
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-primary text-xl shrink-0" aria-hidden="true">
                  verified_user
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Privacy &amp; Public Link Permission
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Your checklists stay private by default. Confirm below to create a unique
                    <strong> view-only</strong> public link for this checklist.
                  </p>
                  <ul className="font-body text-label-sm text-on-surface-variant space-y-1 mt-1">
                    <li>• Includes: checklist title, categories, packed &amp; remaining items, readiness %, and share date.</li>
                    <li>• Never exposes: your email address, phone number, handle, or account details.</li>
                    <li>• Viewers cannot edit your checklist, and you can stop sharing anytime.</li>
                  </ul>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handlePublishShare()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    link
                  </span>
                  <span>
                    {busyAction === 'publish'
                      ? 'Generating Secure Link…'
                      : 'Allow View-Only Link & Share'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Active Shareable Link Box */}
              <div className="rounded-lg border border-primary/35 bg-primary/5 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-body text-label-sm text-primary font-semibold">
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      public
                    </span>
                    Public View-Only Link Active (Zero PII Exposed)
                  </span>
                  {onPreviewSharedLink && (
                    <button
                      type="button"
                      onClick={() => onPreviewSharedLink(activeShare.shareId)}
                      className="font-body text-label-sm text-primary hover:underline cursor-pointer"
                    >
                      Preview Public Page →
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Shareable checklist URL"
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 rounded-md bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-label-sm px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => void copyText(shareUrl, 'Checklist link copied to clipboard.')}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-sm whitespace-nowrap cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      content_copy
                    </span>
                    <span>Copy Link</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-outline-variant/60">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSyncLatest()}
                    className="inline-flex items-center gap-1 font-body text-label-sm text-primary hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      sync
                    </span>
                    <span>
                      {busyAction === 'sync' ? 'Syncing…' : 'Sync Latest Checklist Changes'}
                    </span>
                  </button>

                  {confirmRevoke ? (
                    <div className="flex items-center gap-2">
                      <span className="font-body text-label-sm text-error">Disable link?</span>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleRevokeShare()}
                        className="px-2.5 py-1 rounded bg-error text-on-error font-body text-label-sm cursor-pointer"
                      >
                        {busyAction === 'revoke' ? 'Revoking…' : 'Yes, Stop Sharing'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevoke(false)}
                        className="font-body text-label-sm text-on-surface-variant cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRevoke(true)}
                      className="inline-flex items-center gap-1 font-body text-label-sm text-error hover:underline cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        link_off
                      </span>
                      <span>Stop Sharing (Revoke Link)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Automatic Share Message Preview */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-label-sm text-on-surface-variant font-medium">
                    Ready-to-Share Message
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(shareMessage, 'Full share message copied!')}
                    className="font-body text-label-sm text-primary hover:underline cursor-pointer"
                  >
                    Copy Message
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={6}
                  value={shareMessage}
                  aria-label="Automatic sharing message"
                  className="w-full rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm p-3 resize-none"
                />
              </div>

              {/* Social & Messaging Sharing Channels */}
              <div className="flex flex-col gap-2">
                <span className="font-body text-label-sm text-on-surface-variant font-medium">
                  Share via Social &amp; Messaging
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {supportsWebShare && (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-sm cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        ios_share
                      </span>
                      <span>Device Share Menu</span>
                    </button>
                  )}

                  <a
                    href={`https://wa.me/?text=${encodedMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface font-body text-label-sm"
                  >
                    <span className="material-symbols-outlined text-lg text-[#1F7A4C]" aria-hidden="true">
                      chat
                    </span>
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={`https://t.me/share/url?url=${encodedUrl}&text=${telegramShortText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface font-body text-label-sm"
                  >
                    <span className="material-symbols-outlined text-lg text-[#2481CC]" aria-hidden="true">
                      send
                    </span>
                    <span>Telegram</span>
                  </a>

                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface font-body text-label-sm"
                  >
                    <span className="material-symbols-outlined text-lg text-[#1877F2]" aria-hidden="true">
                      public
                    </span>
                    <span>Facebook</span>
                  </a>

                  <a
                    href="https://www.messenger.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      void copyText(
                        shareMessage,
                        'Checklist message & link copied — paste directly into Messenger.',
                      )
                    }
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface font-body text-label-sm"
                  >
                    <span className="material-symbols-outlined text-lg text-[#6B4EFF]" aria-hidden="true">
                      forum
                    </span>
                    <span>Messenger</span>
                  </a>

                  <a
                    href={`https://mail.google.com/mail/?view=cm&fs=1&su=${gmailSubject}&body=${encodedMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface font-body text-label-sm"
                  >
                    <span className="material-symbols-outlined text-lg text-[#C5221F]" aria-hidden="true">
                      mail
                    </span>
                    <span>Gmail</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      void copyText(
                        shareMessage,
                        'Caption & link copied! Download or share your Story image below for Instagram.',
                      );
                    }}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary text-on-surface font-body text-label-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg text-[#C13584]" aria-hidden="true">
                      photo_camera
                    </span>
                    <span>Instagram</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Section 2: Downloadable Checklist Image (Available for Stories / All Users) */}
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-headline text-title-md text-on-surface">
                Checklist Story Card (PNG)
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Save a mobile-ready visual summary with your packed &amp; remaining items for
                Instagram Stories, Facebook Stories, or WhatsApp Status.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleDownloadImage()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-secondary text-on-secondary hover:opacity-90 disabled:opacity-50 font-body text-label-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  download
                </span>
                <span>{busyAction === 'image' ? 'Creating PNG…' : 'Download Image'}</span>
              </button>
              {supportsWebShare && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleNativeImageShare()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-outline-variant bg-surface-container-lowest hover:border-primary text-on-surface font-body text-label-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    share
                  </span>
                  <span>Share Image</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
