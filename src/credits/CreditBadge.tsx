import { useI18n } from '../i18n/I18nProvider';
import { useCreditsContext } from './credits-context';

export function CreditBadge() {
  const { t } = useI18n();
  const { balance, loading, refresh, openUpgrade } = useCreditsContext();

  if (loading) {
    return (
      <button
        className="credit-badge is-loading"
        type="button"
        disabled
        aria-label={t('credits.loading')}
      >
        <span className="credit-badge-icon" aria-hidden="true">◈</span>
        <span className="credit-badge-skeleton" aria-hidden="true" />
      </button>
    );
  }

  if (balance === null) {
    return (
      <button
        className="credit-badge is-error"
        type="button"
        aria-label={t('credits.retry')}
        title={t('credits.loadFailed')}
        onClick={() => void refresh()}
      >
        <span className="credit-badge-icon" aria-hidden="true">↻</span>
        <span>{t('common.retry')}</span>
      </button>
    );
  }

  return (
    <button
      className="credit-badge"
      type="button"
      aria-label={t('credits.ariaLabel', { count: balance })}
      onClick={() => openUpgrade('manual')}
    >
      <span className="credit-badge-icon" aria-hidden="true">◈</span>
      <span>{t('common.credits', { count: balance })}</span>
    </button>
  );
}
