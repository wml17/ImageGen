import { useI18n } from '../i18n/I18nProvider';

export function StudioPage() {
  const { t } = useI18n();
  return (
    <main id="main-content">
      <h1>{t('studio.title')}</h1>
    </main>
  );
}
