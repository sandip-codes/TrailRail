import type { RouteName } from '../data/trailData';
import { PWAInstallButton } from './pwa/PWAInstallButton';

interface FooterProps {
  onNavigate: (route: RouteName, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-deep-charcoal text-warm-cream border-t border-outline/30">
      <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-xl pb-gutter-xl border-b border-outline/30">
          <div className="md:col-span-5 flex flex-col gap-gutter-sm">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="self-start flex items-center gap-gutter-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warm-cream rounded-md cursor-pointer"
            >
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-on-primary">
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 19L9.5 7L14 14L17 10L21 19H3Z" />
                </svg>
              </span>
              <span className="font-headline text-headline-sm text-on-primary">TrailRail</span>
            </button>
            <p className="font-body text-body-md text-earthy-beige max-w-sm">
              A beginner-friendly outdoor adventure guide, backpacking preparation hub, and
              destination discovery platform for exploring India&apos;s trails with confidence.
            </p>
            <p className="font-body text-label-lg text-secondary pt-1">
              Explore More. Prepare Better. Travel Smarter.
            </p>
          </div>

          <div className="md:col-span-3 flex flex-col items-start gap-gutter-xs">
            <h3 className="font-body text-label-lg text-on-primary mb-1">Platform</h3>
            <button
              type="button"
              onClick={() => onNavigate('home', 'explore')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Explore Destinations
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home', 'start-here')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Trekking Guides
            </button>
            <button
              type="button"
              onClick={() => onNavigate('checklist')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Backpacking Checklist
            </button>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Budget Planner
            </button>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Community
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              My Dashboard
            </button>
            <div className="pt-1">
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col items-start gap-gutter-xs">
            <h3 className="font-body text-label-lg text-on-primary mb-1">Company</h3>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home', 'contact')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home', 'seasons')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home', 'seasons')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Terms and Conditions
            </button>
          </div>

          <div className="md:col-span-2 flex flex-col items-start gap-gutter-xs">
            <h3 className="font-body text-label-lg text-on-primary mb-1">Follow</h3>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Instagram (Soon)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              YouTube (Soon)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="font-body text-body-sm text-earthy-beige hover:text-on-primary transition-colors cursor-pointer"
            >
              Journal (Soon)
            </button>
          </div>
        </div>

        <div className="pt-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-sm text-body-sm text-earthy-beige">
          <p>© 2026 TrailRail. Demonstration build — illustrative data for preview.</p>
          <p>Trail photography by real trekkers via Wikimedia Commons (CC BY / CC BY-SA / Public Domain).</p>
        </div>
      </div>
    </footer>
  );
}
