import { FormEvent, useState } from 'react';
import { HERO_IMAGE, type RouteName } from '../data/trailData';
import { TrailImage } from '../components/TrailImage';

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  notice?: string | null;
  onLogin: (identifier: string, password: string) => Promise<string | null>;
  onSignUp: (payload: {
    displayName: string;
    email: string;
    handle: string;
    password: string;
    tagline: string;
    city: string;
    state: string;
    country: string;
  }) => Promise<string | null>;
  onDemoLogin: () => Promise<void>;
  onNavigate: (route: RouteName) => void;
}

export function AuthPage({
  initialMode = 'login',
  notice,
  onLogin,
  onSignUp,
  onDemoLogin,
  onNavigate,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [tagline, setTagline] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('India');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const err = await onLogin(identifier, password);
        if (err) setError(err);
      } else {
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        const err = await onSignUp({
          displayName,
          email,
          handle,
          password,
          tagline,
          city,
          state: stateName,
          country,
        });
        if (err) setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onDemoLogin();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 py-gutter-xl md:py-section">
      <div className="max-w-5xl mx-auto px-gutter-md md:px-gutter-xl">
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left visual panel */}
          <div className="lg:col-span-5 relative bg-deep-charcoal text-warm-cream min-h-[240px] lg:min-h-[580px] flex flex-col justify-between p-gutter-xl overflow-hidden">
            <TrailImage
              src={HERO_IMAGE}
              alt="Himalayan mountain ridge at sunrise"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-deep-charcoal/75" aria-hidden="true" />

            <div className="relative z-10 flex flex-col gap-gutter-sm">
              <span className="font-body text-label-sm text-secondary uppercase tracking-wider">
                Personal Basecamp
              </span>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-on-primary text-balance">
                Your Trails, Gear &amp; Stories in One Place.
              </h1>
              <p className="font-body text-body-md text-earthy-beige text-pretty">
                Sign in to TrailRail to maintain your personal bucket list, customize gear lists for
                every trek, publish trail photos, and personalize your explorer profile.
              </p>
            </div>

            <ul className="relative z-10 flex flex-col gap-2.5 pt-gutter-lg text-body-sm text-warm-cream">
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  bookmark_added
                </span>
                <span>Save, plan &amp; mark completed bucket list treks</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  backpack
                </span>
                <span>Separate packing checklists with quantities per trek</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  photo_camera
                </span>
                <span>Share photo posts, like &amp; comment with trekkers</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  shield_person
                </span>
                <span>Custom profile with location &amp; privacy controls</span>
              </li>
            </ul>
          </div>

          {/* Right auth form */}
          <div className="lg:col-span-7 p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg justify-center">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div
                className="inline-flex rounded-md bg-surface-container-low border border-outline-variant p-1"
                role="tablist"
                aria-label="Account authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`px-4 py-2 rounded-sm font-body text-label-lg transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`px-4 py-2 rounded-sm font-body text-label-lg transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="font-body text-label-sm text-on-surface-variant hover:text-primary cursor-pointer"
              >
                Continue as guest
              </button>
            </div>

            {notice && (
              <div className="rounded-md bg-secondary-container text-on-secondary-container px-gutter-md py-3 font-body text-body-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
                  info
                </span>
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-md border border-error/50 bg-error/10 text-error px-gutter-md py-3 font-body text-body-sm flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
                  error
                </span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              {mode === 'login' ? (
                <>
                  <div>
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Welcome back to TrailRail
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Log in with your email address or @handle saved in this browser.
                    </p>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">
                      Email or @handle
                    </span>
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="you@example.com or @alex_himalayas"
                      className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">Password</span>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-md py-2.5 pl-3 pr-11 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xl" aria-hidden="true">
                          {showPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </label>
                </>
              ) : (
                <>
                  <div>
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Create your explorer account
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Set up your profile now—you can customize your photo and privacy anytime.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">Display Name *</span>
                      <input
                        type="text"
                        required
                        maxLength={50}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">
                        Handle (optional)
                      </span>
                      <input
                        type="text"
                        maxLength={32}
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        placeholder="@alex_treks"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-lg text-on-surface">Email Address *</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@example.com"
                      className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">Password *</span>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-lg text-on-surface">
                        Confirm Password *
                      </span>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-sm text-on-surface-variant">
                      Personal tagline (optional)
                    </span>
                    <input
                      type="text"
                      maxLength={140}
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      placeholder="Mountains are calling, and I must go."
                      className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-on-surface-variant">City</span>
                      <input
                        type="text"
                        maxLength={40}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Darjeeling"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-on-surface-variant">State</span>
                      <input
                        type="text"
                        maxLength={40}
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="West Bengal"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-on-surface-variant">
                        Country
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        placeholder="India"
                        className="rounded-md bg-surface border border-outline-variant text-on-surface font-body text-body-sm py-2 px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 inline-flex items-center justify-center gap-2 px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 transition-colors font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {mode === 'login' ? 'login' : 'person_add'}
                </span>
                <span>
                  {submitting
                    ? 'Please wait…'
                    : mode === 'login'
                      ? 'Log In to Dashboard'
                      : 'Create Account'}
                </span>
              </button>
            </form>

            <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-sm">
              <button
                type="button"
                disabled={submitting}
                onClick={handleDemo}
                className="inline-flex items-center justify-center gap-2 px-gutter-md py-2.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container transition-colors font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">
                  hiking
                </span>
                <span>Try Demo Explorer Account (Alex)</span>
              </button>
              <p className="font-body text-body-sm text-on-surface-variant text-center">
                Accounts, bucket lists, checklists, and posts are stored locally in this browser.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
