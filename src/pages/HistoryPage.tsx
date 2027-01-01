import { useI18n } from '../i18n/I18nProvider';

export function HistoryPage() {
  const { t } = useI18n();
  return (
    <main id="main-content">
      <h1>{t('history.title')}</h1>
    </main>
  );
}
