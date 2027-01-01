import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider';
import { GenerationCard } from './GenerationCard';
import { GenerationDetail } from './GenerationDetail';
import { useHistory } from './useHistory';
import './history.css';

export function HistoryPage() {
  const { t } = useI18n();
  const { rows, urls, imageErrors, loading, error, refresh, retryImage } = useHistory();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const closeDetail = useCallback(() => setSelectedId(null), []);
  const selected = selectedId ? rows.find((row) => row.id === selectedId) ?? null : null;

  return (
    <main id="main-content" className="history-page">
      <div className="history-shell">
        <header className="history-head">
          <div>
            <p className="history-eyebrow"><span aria-hidden="true">✦</span> INKGLOW ARCHIVE</p>
            <h1>{t('history.title')}</h1>
            <p className="history-subtitle">{t('history.subtitle')}</p>
          </div>
          {!loading && !error && <p className="history-count">{t('history.count', { count: rows.length })}</p>}
        </header>

        {loading && (
          <section className="history-skeleton" data-testid="history-skeleton" role="status" aria-live="polite">
            <span className="sr-only">{t('history.loading')}</span>
            <p className="history-skeleton-label" aria-hidden="true">{t('history.loading')}</p>
            <div className="history-skeleton-grid" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((item) => (
                <div className="history-skeleton-card" key={item}><span /><i /><i /></div>
              ))}
            </div>
          </section>
        )}

        {!loading && error && (
          <section className="history-state history-error" role="alert">
            <span className="history-state-icon" aria-hidden="true">!</span>
            <h2>{t('history.errorTitle')}</h2>
            <p>{t('history.errorBody')}</p>
            <button type="button" onClick={() => void refresh()}>{t('common.retry')}</button>
          </section>
        )}

        {!loading && !error && rows.length === 0 && (
          <section className="history-state history-empty">
            <span className="history-empty-aperture" aria-hidden="true"><i>✦</i></span>
            <h2>{t('history.emptyTitle')}</h2>
            <p>{t('history.emptyBody')}</p>
            <Link to="/studio">{t('history.emptyCta')}<span aria-hidden="true"> ↗</span></Link>
          </section>
        )}

        {!loading && !error && rows.length > 0 && (
          <section className="history-grid" aria-label={t('history.title')}>
            {rows.map((row) => (
              <GenerationCard
                key={row.id}
                row={row}
                imageUrl={urls[row.id]}
                imageLoading={row.status === 'succeeded' && !urls[row.id] && !imageErrors[row.id]}
                imageError={Boolean(imageErrors[row.id])}
                onOpen={() => setSelectedId(row.id)}
                onRetryImage={() => retryImage(row.id)}
              />
            ))}
          </section>
        )}
      </div>

      {selected && (
        <GenerationDetail
          row={selected}
          imageUrl={urls[selected.id]}
          imageLoading={selected.status === 'succeeded' && !urls[selected.id] && !imageErrors[selected.id]}
          imageError={Boolean(imageErrors[selected.id])}
          onClose={closeDetail}
          onRetryImage={() => retryImage(selected.id)}
        />
      )}
    </main>
  );
}
