import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { renderDemoSvg } from '../../supabase/functions/_shared/provider.ts';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';
import { useAuth, type AuthResult } from './AuthProvider';
import './auth.css';

type LoginMode = 'signin' | 'signup';

function emailLooksValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function destinationFromState(state: unknown): string {
  if (state && typeof state === 'object' && 'from' in state) {
    const from = (state as { from?: unknown }).from;
    if (from === '/studio' || from === '/history') return from;
  }
  return '/studio';
}

export function LoginPage() {
  const { t } = useI18n();
  const { signIn, signUp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mode, setMode] = useState<LoginMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<MessageKey | null>(null);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const asideArt = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    renderDemoSvg({ imageType: 'wallpaper_background', ratio: '4:5' }),
  )}`;

  function switchMode(next: LoginMode) {
    setMode(next);
    setFieldError(null);
    setSubmitError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    setSubmitError(null);

    if (!trimmedEmail) {
      setFieldError('auth.errorEmailRequired');
      return;
    }
    if (!emailLooksValid(trimmedEmail)) {
      setFieldError('auth.errorEmailInvalid');
      return;
    }
    if (!password) {
      setFieldError('auth.errorPasswordRequired');
      return;
    }
    if ([...password].length < 8) {
      setFieldError('auth.errorPasswordLength');
      return;
    }

    setFieldError(null);
    setSubmitting(true);
    const result: AuthResult =
      mode === 'signin'
        ? await signIn(trimmedEmail, password)
        : await signUp(trimmedEmail, password);
    setSubmitting(false);

    if (result.errorKey) {
      setSubmitError(result.errorKey);
      return;
    }

    navigate(destinationFromState(location.state), { replace: true });
  }

  const isSignIn = mode === 'signin';

  return (
    <main className="login-page" id="main-content">
      <aside className="login-art" aria-hidden="true">
        <img src={asideArt} alt="" />
        <div className="login-art-copy">
          <span>{t('auth.asideEyebrow')}</span>
          <h2>{t('auth.asideTitle')}</h2>
          <p>{t('auth.asideBody')}</p>
        </div>
      </aside>

      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-card">
          {location.state && destinationFromState(location.state) === '/studio' && (
            <p className="login-continue">{t('auth.continueAfterLogin')}</p>
          )}
          <h1 id="login-title">{isSignIn ? t('auth.signInTitle') : t('auth.signUpTitle')}</h1>
          <p className="login-subtitle">
            {isSignIn ? t('auth.signInSubtitle') : t('auth.signUpSubtitle')}
          </p>

          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="login-email">{t('auth.emailLabel')}</label>
              <input
                id="login-email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">{t('auth.passwordLabel')}</label>
              <span className="password-row">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={isSignIn ? 'current-password' : 'new-password'}
                  placeholder={t('auth.passwordPlaceholder')}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  {showPassword ? '⊙' : '◉'}
                </button>
              </span>
            </div>

            <p className="field-error" role="alert">
              {fieldError ? t(fieldError) : submitError ? t(submitError) : ''}
            </p>

            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting
                ? isSignIn
                  ? t('auth.signingIn')
                  : t('auth.signingUp')
                : isSignIn
                  ? t('auth.signInButton')
                  : t('auth.signUpButton')}
            </button>
          </form>

          <p className="auth-note">{t('auth.noRecoveryNote')}</p>

          <button
            type="button"
            className="switch-mode"
            onClick={() => switchMode(isSignIn ? 'signup' : 'signin')}
          >
            {isSignIn ? t('auth.switchToSignUp') : t('auth.switchToSignIn')}
          </button>

          <Link className="back-home" to="/">
            {t('common.backHome')}
          </Link>
        </div>
      </section>
    </main>
  );
}
