import { useEffect, useRef, useState } from 'react';
import type { DashboardTab, ThemeMode, UserProfile } from '../data/accountStore';
import type { RouteName } from '../data/trailData';
import { UserAvatar } from './UserAvatar';
import { PWAInstallButton } from './pwa/PWAInstallButton';

interface NavbarProps {
  activeRoute: RouteName;
  themeMode: ThemeMode;
  currentUser: UserProfile | null;
  onToggleTheme: () => void;
  onNavigate: (route: RouteName, sectionId?: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenDashboard: (tab: DashboardTab) => void;
  onOpenOwnProfile: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeRoute,
  themeMode,
  currentUser,
  onToggleTheme,
  onNavigate,
  onOpenAuth,
  onOpenDashboard,
  onOpenOwnProfile,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const go = (route: RouteName, sectionId?: string) => {
    setMobileOpen(false);
    setMenuOpen(false);
    onNavigate(route, sectionId);
  };

  const navLinkClass = (isActive: boolean, strongHome = false) => {
    if (isActive) {
      return strongHome
        ? 'font-body text-label-lg text-on-surface hover:text-primary transition-colors duration-state-change font-medium whitespace-nowrap shrink-0 cursor-pointer'
        : 'font-body text-label-lg text-primary border-b-2 border-primary pb-0.5 font-medium whitespace-nowrap shrink-0 cursor-pointer';
    }
    return 'font-body text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-state-change font-medium whitespace-nowrap shrink-0 cursor-pointer';
  };

  const mobileLinkClass = (isActive: boolean, strongHome = false) => {
    if (isActive) {
      return strongHome
        ? 'py-2 text-left font-body text-label-lg text-on-surface font-medium cursor-pointer'
        : 'py-2 text-left font-body text-label-lg text-primary font-medium cursor-pointer';
    }
    return 'py-2 text-left font-body text-label-lg text-on-surface-variant hover:text-primary font-medium cursor-pointer';
  };

  return (
    <header className="sticky top-0 z-50 bg-surface/95 backdrop-blur-xs border-b border-outline-variant pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl h-20 flex items-center justify-between gap-gutter-md">
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-gutter-sm text-left text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md shrink-0 cursor-pointer"
        >
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-primary text-on-primary shrink-0">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 19L9.5 7L14 14L17 10L21 19H3Z" />
              <path d="M9.5 7L11.5 10.5" />
            </svg>
          </span>
          <span className="flex flex-col">
            <span className="font-headline text-headline-sm text-on-surface leading-none whitespace-nowrap">
              TrailRail
            </span>
            <span className="font-body text-label-sm text-on-surface-variant whitespace-nowrap hidden sm:block">
              First-Time Trail Guide
            </span>
          </span>
        </button>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-5 xl:gap-gutter-lg">
          <button
            type="button"
            onClick={() => go('home')}
            className={navLinkClass(activeRoute === 'home', true)}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => (activeRoute === 'home' ? go('home', 'explore') : go('destination'))}
            className={navLinkClass(activeRoute === 'destination')}
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => go('destination', 'trail-maps')}
            className="font-body text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-state-change font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Trail Maps
          </button>
          <button
            type="button"
            onClick={() => go('checklist')}
            className={navLinkClass(activeRoute === 'checklist')}
          >
            Checklist
          </button>
          <button
            type="button"
            onClick={() => go('budget')}
            className={navLinkClass(activeRoute === 'budget')}
          >
            Budget Planner
          </button>
          <button
            type="button"
            onClick={() => go('community')}
            className={navLinkClass(activeRoute === 'community')}
          >
            Community
          </button>
          {currentUser && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenDashboard('overview');
              }}
              className={navLinkClass(activeRoute === 'dashboard')}
            >
              Dashboard
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="navbar" />

          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              {themeMode === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
            <span className="hidden xl:inline font-body text-label-sm">
              {themeMode === 'dark' ? 'Light' : 'Dark'}
            </span>
          </button>

          {currentUser ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 h-10 pl-1.5 pr-2.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:border-primary transition-colors cursor-pointer"
              >
                <UserAvatar src={currentUser.avatar} name={currentUser.displayName} size="xs" />
                <span className="hidden sm:inline font-body text-label-sm font-medium max-w-[110px] truncate">
                  {currentUser.displayName}
                </span>
                <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden="true">
                  expand_more
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg py-1.5 z-50"
                >
                  <div className="px-3.5 py-2 border-b border-outline-variant">
                    <p className="font-body text-label-lg text-on-surface truncate">
                      {currentUser.displayName}
                    </p>
                    <p className="font-body text-label-sm text-on-surface-variant truncate">
                      {currentUser.handle}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDashboard('overview');
                    }}
                    className="w-full px-3.5 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                      space_dashboard
                    </span>
                    <span>Dashboard</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDashboard('bucket-list');
                    }}
                    className="w-full px-3.5 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                      bookmark
                    </span>
                    <span>My Bucket List</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDashboard('checklists');
                    }}
                    className="w-full px-3.5 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                      backpack
                    </span>
                    <span>Trek Checklists</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDashboard('my-posts');
                    }}
                    className="w-full px-3.5 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                      article
                    </span>
                    <span>My Posts</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenOwnProfile();
                    }}
                    className="w-full px-3.5 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                      person
                    </span>
                    <span>Profile &amp; Theme</span>
                  </button>
                  <div className="my-1 border-t border-outline-variant" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3.5 py-2 text-left font-body text-body-sm text-error hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      logout
                    </span>
                    <span>Log Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center justify-center h-10 px-3.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:border-primary transition-colors font-body text-label-lg whitespace-nowrap cursor-pointer"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex items-center justify-center h-10 px-4 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors font-body text-label-lg whitespace-nowrap cursor-pointer"
              >
                Sign Up
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              {mobileOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-outline-variant bg-surface px-gutter-md py-gutter-md">
          <nav aria-label="Mobile" className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => go('home')}
              className={mobileLinkClass(activeRoute === 'home', true)}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => (activeRoute === 'home' ? go('home', 'explore') : go('destination'))}
              className={mobileLinkClass(activeRoute === 'destination')}
            >
              Explore Destinations
            </button>
            <button
              type="button"
              onClick={() => go('checklist')}
              className={mobileLinkClass(activeRoute === 'checklist')}
            >
              Backpacking Checklist
            </button>
            <button
              type="button"
              onClick={() => go('destination', 'trail-maps')}
              className="py-2 text-left font-body text-label-lg text-on-surface-variant hover:text-primary font-medium cursor-pointer"
            >
              Trail Maps
            </button>
            <button
              type="button"
              onClick={() => go('budget')}
              className={mobileLinkClass(activeRoute === 'budget')}
            >
              Budget Planner
            </button>
            <button
              type="button"
              onClick={() => go('community')}
              className={mobileLinkClass(activeRoute === 'community')}
            >
              Community
            </button>
            {currentUser ? (
              <>
                <div className="my-1 border-t border-outline-variant" />
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenDashboard('overview');
                  }}
                  className={mobileLinkClass(activeRoute === 'dashboard')}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenDashboard('bucket-list');
                  }}
                  className={mobileLinkClass(false)}
                >
                  My Bucket List
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenDashboard('my-posts');
                  }}
                  className={mobileLinkClass(false)}
                >
                  My Posts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenOwnProfile();
                  }}
                  className={mobileLinkClass(activeRoute === 'profile')}
                >
                  My Profile
                </button>
              </>
            ) : (
              <div className="mt-2 pt-2 border-t border-outline-variant grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('login');
                  }}
                  className="py-2.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-label-lg cursor-pointer"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('signup');
                  }}
                  className="py-2.5 rounded-md bg-primary text-on-primary font-body text-label-lg cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            )}
            <div className="pt-2">
              <PWAInstallButton
                variant="mobile-menu"
                onActionTaken={() => setMobileOpen(false)}
              />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
