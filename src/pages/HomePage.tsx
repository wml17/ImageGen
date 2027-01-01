import { useI18n } from '../i18n/I18nProvider';

export function HomePage() {
  const { t } = useI18n();
  return (
    <main id="main-content">
      <h1>{t('home.title')}</h1>
    </main>
  );
}
