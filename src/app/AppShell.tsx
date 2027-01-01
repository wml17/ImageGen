import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { CreditBadge } from '../credits/CreditBadge';
import { Logo } from '../components/Logo';
import { useI18n } from '../i18n/I18nProvider';
import './app.css';

export function AppShell() {
  const { t, locale, setLocale } = useI18n();
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {t('nav.skipToContent')}
      </a>
      <header className="app-header">
        <NavLink className="brand" to="/" aria-label={t('brand.name')}>
          <Logo decorative />
        </NavLink>

        <button
          className="menu-button"
          type="button"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? t('nav.closeMenu') : t('nav.menu')}
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={menuOpen ? 'app-nav is-open' : 'app-nav'} aria-label={t('nav.account')}>
          <NavLink to="/" end onClick={() => setMenuOpen(false)}>
            {t('nav.home')}
          </NavLink>
          <NavLink to="/studio" onClick={() => setMenuOpen(false)}>
            {t('nav.studio')}
          </NavLink>
          {user && (
            <NavLink to="/history" onClick={() => setMenuOpen(false)}>
              {t('nav.history')}
            </NavLink>
          )}

          <button
            className="language-switch"
            type="button"
            aria-label={`${locale === 'zh' ? 'EN' : '中'} · ${t('nav.switchLanguage')}`}
            onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}
          >
            {locale === 'zh' ? 'EN' : '中'}
          </button>

          {user ? (
            <>
              <CreditBadge />
              <button
                className="nav-action"
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void signOut();
                }}
              >
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <NavLink className="nav-action" to="/login" onClick={() => setMenuOpen(false)}>
              {t('nav.login')}
            </NavLink>
          )}
        </nav>
      </header>
      <Outlet />
    </div>
  );
}
