import { useState, type FormEvent } from 'react';
import { HERO_IMAGE, type RouteName } from '../data/trailData';
import { TrailImage } from '../components/TrailImage';

interface AuthPageProps {
  notice?: string | null;
  pendingVerificationEmail?: string | null;
  onGoogleSignIn: () => Promise<string | null>;
  onEmailSignIn?: (email: string, password: string) => Promise<string | null>;
  onEmailSignUp?: (name: string, email: string, password: string) => Promise<string | null>;
  onCheckVerification?: () => Promise<string | null>;
  onResendVerification?: () => Promise<string | null>;
  onCancelVerification?: () => void;
  onNavigate: (route: RouteName) => void;
}

export function AuthPage({
  notice,
  pendingVerificationEmail,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onCheckVerification,
  onResendVerification,
  onCancelVerification,
  onNavigate,
}: AuthPageProps) {
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [authTab, setAuthTab] = useState<'google' | 'signin' | 'signup'>('google');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleGoogle = async () => {
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const err = await onGoogleSignIn();
      if (err) setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (authTab === 'signup' && onEmailSignUp) {
        const err = await onEmailSignUp(fullName, email, password);
        if (err) setError(err);
      } else if (authTab === 'signin' && onEmailSignIn) {
        const err = await onEmailSignIn(email, password);
        if (err) setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!onCheckVerification) return;
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const err = await onCheckVerification();
      if (err) setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!onResendVerification) return;
    setError(null);
    setSubmitting(true);
    try {
      const err = await onResendVerification();
      if (err) {
        setError(err);
      } else {
        setInfoMsg('Verification email sent. Please check your inbox and spam folder.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 py-gutter-xl md:py-section">
      <div className="max-w-5xl mx-auto px-gutter-md md:px-gutter-xl">
        <div className="rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left visual panel */}
          <div className="lg:col-span-6 relative bg-deep-charcoal text-warm-cream min-h-[260px] lg:min-h-[500px] flex flex-col justify-between p-gutter-xl overflow-hidden">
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
                Your Trails, Gear &amp; Stories — Synced Everywhere.
              </h1>
              <p className="font-body text-body-md text-earthy-beige text-pretty">
                Sign in with your Google account or verified email to save your personal bucket list,
                customize gear checklists for every trek, publish trail photos, and personalize your
                explorer profile across devices.
              </p>
            </div>

            <ul className="relative z-10 flex flex-col gap-2.5 pt-gutter-lg text-body-sm text-warm-cream">
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  bookmark_added
                </span>
                <span>Cloud-synced bucket list with planned &amp; completed status</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  backpack
                </span>
                <span>Separate essential gear checklists with quantities per trek</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  photo_camera
                </span>
                <span>Publish real community posts, upload photos &amp; comment</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-lg" aria-hidden="true">
                  shield_person
                </span>
                <span>Custom profile with location &amp; privacy visibility controls</span>
              </li>
            </ul>
          </div>

          {/* Right Sign-In & Registration panel */}
          <div className="lg:col-span-6 p-gutter-lg md:p-gutter-xl flex flex-col justify-center gap-gutter-md">
            <div className="flex flex-col gap-1.5">
              <span className="font-body text-label-sm text-primary uppercase tracking-wider">
                Account Access
              </span>
              <h2 className="font-headline text-headline-md text-on-surface">
                {pendingVerificationEmail
                  ? 'Verify your email address'
                  : 'Sign in or create your account'}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                {pendingVerificationEmail
                  ? `We sent a verification link to ${pendingVerificationEmail}. Confirm it once to activate your TrailMate account.`
                  : 'Continue with Google in one click, or sign in with your verified email and password.'}
              </p>
            </div>

            {notice && !pendingVerificationEmail && (
              <div className="rounded-md bg-secondary-container text-on-secondary-container px-gutter-md py-3 font-body text-body-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
                  info
                </span>
                <span>{notice}</span>
              </div>
            )}

            {infoMsg && (
              <div className="rounded-md bg-primary/10 border border-primary/30 text-primary px-gutter-md py-3 font-body text-body-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
                  mark_email_read
                </span>
                <span>{infoMsg}</span>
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

            {pendingVerificationEmail ? (
              <div className="flex flex-col gap-gutter-sm">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckVerified}
                  className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    verified
                  </span>
                  <span>
                    {submitting ? 'Checking status…' : "I've verified my email — Continue"}
                  </span>
                </button>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleResend}
                    className="font-body text-label-sm text-primary hover:underline cursor-pointer"
                  >
                    Resend verification email
                  </button>
                  {onCancelVerification && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={onCancelVerification}
                      className="font-body text-label-sm text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      Use another account
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div
                  className="grid grid-cols-3 rounded-md bg-surface-container-low border border-outline-variant p-1 gap-1"
                  role="tablist"
                  aria-label="Sign-in method"
                >
                  {(
                    [
                      { id: 'google', label: 'Google' },
                      { id: 'signin', label: 'Email Sign In' },
                      { id: 'signup', label: 'Create Account' },
                    ] as const
                  ).map((t) => {
                    const active = authTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setAuthTab(t.id);
                          setError(null);
                          setInfoMsg(null);
                        }}
                        className={`px-2 py-2 rounded-sm font-body text-label-sm transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {authTab === 'google' ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogle}
                    className="w-full inline-flex items-center justify-center gap-3 px-gutter-lg py-3.5 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 transition-colors font-body text-label-lg cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.93 2.29-1.98 2.99v2.48h3.2c1.87-1.72 2.95-4.26 2.95-7.25 0-.4-.04-.81-.11-1.2z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.88"
                        d="M12.17 21c2.68 0 4.93-.89 6.57-2.41l-3.2-2.48c-.89.6-2.02.95-3.37.95-2.59 0-4.79-1.75-5.57-4.1H3.29v2.56A9.93 9.93 0 0 0 12.17 21z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.76"
                        d="M6.6 12.96a5.98 5.98 0 0 1 0-3.92V6.48H3.29a9.93 9.93 0 0 0 0 8.96l3.31-2.48z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.92"
                        d="M12.17 4.94c1.46 0 2.77.5 3.8 1.49l2.85-2.85C17.09 1.98 14.84 1 12.17 1a9.93 9.93 0 0 0-8.88 5.48L6.6 9.04c.78-2.35 2.98-4.1 5.57-4.1z"
                      />
                    </svg>
                    <span>{submitting ? 'Signing in with Google…' : 'Continue with Google'}</span>
                  </button>
                ) : (
                  <form onSubmit={handleEmailSubmit} className="flex flex-col gap-gutter-sm">
                    {authTab === 'signup' && (
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-label-sm text-on-surface">Full Name</span>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                        />
                      </label>
                    )}
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-on-surface">Email Address</span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-on-surface">Password</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={authTab === 'signup' ? 'At least 6 characters' : 'Your password'}
                        className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm py-2.5 px-3 focus:outline-none focus:border-primary"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="mt-1 w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-3 rounded-md bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 transition-colors font-body text-label-lg cursor-pointer"
                    >
                      <span>
                        {submitting
                          ? authTab === 'signup'
                            ? 'Creating account…'
                            : 'Signing in…'
                          : authTab === 'signup'
                            ? 'Create Account with Email'
                            : 'Sign In with Email'}
                      </span>
                    </button>
                  </form>
                )}
              </>
            )}

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-on-surface-variant">
                Just browsing trails?
              </span>
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="font-body text-label-lg text-primary hover:underline cursor-pointer"
              >
                Continue as guest
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
