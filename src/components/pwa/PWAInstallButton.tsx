import { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'mobile-menu' | 'footer';
  onActionTaken?: () => void;
}

export function PWAInstallButton({
  variant = 'navbar',
  onActionTaken,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isDismissed, install, dismissPrompt } =
    usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Never show install controls once already running as a standalone installed PWA
  if (isInstalled) {
    return null;
  }

  // Respect user's dismissal in the navbar header so we don't repeatedly prompt;
  // footer & mobile menu still keep a discreet manual trigger available if desired.
  const canAutoShowNavbar = !isDismissed;
  if (variant === 'navbar' && !canAutoShowNavbar) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onActionTaken?.();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const buttonNode = (() => {
    if (variant === 'footer') {
      return (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1.5 font-body text-body-sm text-secondary hover:text-on-primary transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            {isIOS ? 'ios_share' : 'install_mobile'}
          </span>
          <span>Install TrailMate App</span>
        </button>
      );
    }

    if (variant === 'mobile-menu') {
      return (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full py-2.5 px-3 rounded-md bg-secondary-container text-on-secondary-container border border-secondary/40 font-body text-label-lg flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              {isIOS ? 'ios_share' : 'install_mobile'}
            </span>
            <span>{isIOS ? 'Add TrailMate to Home Screen' : 'Install TrailMate'}</span>
          </span>
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            chevron_right
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={isIOS ? 'Install TrailMate on iOS' : 'Install TrailMate'}
        title={isIOS ? 'Install TrailMate on iPhone / iPad' : 'Install TrailMate'}
        className="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-md bg-secondary-container border border-secondary/50 text-on-secondary-container hover:bg-secondary hover:text-on-secondary transition-colors font-body text-label-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
      >
        <span className="material-symbols-outlined text-lg" aria-hidden="true">
          {isIOS ? 'ios_share' : 'install_mobile'}
        </span>
        <span className="hidden md:inline">Install TrailMate</span>
        <span className="md:hidden">Install</span>
      </button>
    );
  })();

  return (
    <>
      {buttonNode}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[1px] p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="TrailMate app icon"
                  width={40}
                  height={40}
                  className="w-10 h-10 rounded-lg border border-outline-variant shrink-0"
                />
                <div>
                  <h3 id="ios-install-title" className="font-headline text-headline-sm text-on-surface">
                    Install TrailMate on iOS
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Save to your Home Screen via Safari
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  onActionTaken?.();
                }}
                aria-label="Close installation guide"
                className="p-1 rounded-md text-on-surface-variant hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <ol className="mt-4 space-y-2.5 font-body text-body-sm text-on-surface">
              <li className="flex items-start gap-2.5 rounded-lg bg-surface-container-low p-2.5 border border-outline-variant/60">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-on-primary font-label text-label-sm shrink-0">
                  1
                </span>
                <span>
                  Open this page in <strong>Safari</strong> and tap the{' '}
                  <span className="inline-flex items-center gap-0.5 font-semibold text-primary">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      ios_share
                    </span>
                    Share
                  </span>{' '}
                  button in the toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg bg-surface-container-low p-2.5 border border-outline-variant/60">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-on-primary font-label text-label-sm shrink-0">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then confirm{' '}
                  <strong>Add</strong>.
                </span>
              </li>
            </ol>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  dismissPrompt();
                  setShowIOSGuide(false);
                  onActionTaken?.();
                }}
                className="px-3 py-2 rounded-md border border-outline-variant text-on-surface-variant hover:bg-surface-container font-body text-label-sm cursor-pointer"
              >
                Don&apos;t show again
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  onActionTaken?.();
                }}
                className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-sm font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
