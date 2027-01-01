import { OPTIONS } from '../../supabase/functions/_shared/prompt-core/index.ts';
import { useI18n } from '../i18n/I18nProvider';
import type { GenerationStatus } from '../lib/types';
import { formatHistoryDate, optionLabel } from './format';
import type { HistoryItem } from './types';

interface GenerationCardProps {
  row: HistoryItem;
  imageUrl?: string;
  imageLoading: boolean;
  imageError: boolean;
  onOpen: () => void;
  onRetryImage: () => void;
}

const STATUS: Record<GenerationStatus, { key: 'history.statusPending' | 'history.statusProcessing' | 'history.statusSucceeded' | 'history.statusFailed'; icon: string }> = {
  pending: { key: 'history.statusPending', icon: '◌' },
  processing: { key: 'history.statusProcessing', icon: '✦' },
  succeeded: { key: 'history.statusSucceeded', icon: '✓' },
  failed: { key: 'history.statusFailed', icon: '!' },
};

export function GenerationCard({
  row,
  imageUrl,
  imageLoading,
  imageError,
  onOpen,
  onRetryImage,
}: GenerationCardProps) {
  const { locale, t } = useI18n();
  const status = STATUS[row.status];
  const styleLabel = optionLabel(OPTIONS.style, row.style, locale);
  const dateLabel = formatHistoryDate(row.createdAt, locale);
  const ratioAspect = row.ratio.replace(':', ' / ');
  const imageAlt = t('studio.stageResultAlt', { subject: row.subject });
  const statusLabel = t(status.key);
  const accessibleLabel = [
    t('history.openDetail', { subject: row.subject }),
    statusLabel,
    styleLabel,
    row.ratio,
    dateLabel,
    ...(row.status === 'failed' ? [t('history.refunded')] : []),
  ].join(' · ');

  return (
    <article
      className={`history-card is-${row.status}`}
      data-testid={`history-card-${row.id}`}
      data-status={row.status}
    >
      <button
        className="history-card-open"
        type="button"
        onClick={onOpen}
        aria-label={accessibleLabel}
      >
        <span className="history-card-frame">
          {row.status === 'succeeded' && imageUrl && !imageError ? (
            <img
              className="history-card-image"
              src={imageUrl}
              alt={imageAlt}
              loading="lazy"
              decoding="async"
              width={row.resultWidth ?? undefined}
              height={row.resultHeight ?? undefined}
            />
          ) : (
            <span className="history-card-placeholder" aria-hidden="true">
              <span className="history-placeholder-ratio" style={{ aspectRatio: ratioAspect }}>
                {row.status === 'processing' ? '✦' : row.status === 'failed' ? '×' : '◇'}
              </span>
            </span>
          )}
          <span className={`history-status is-${row.status}`}>
            <span className="history-status-icon" aria-hidden="true">{status.icon}</span>
            {statusLabel}
          </span>
          {row.status === 'succeeded' && imageLoading && !imageError && (
            <span className="history-card-loading" role="status">{t('history.signingImage')}</span>
          )}
        </span>

        <span className="history-card-copy">
          <span className="history-card-subject">{row.subject}</span>
          <span className="history-card-meta">
            <span>{styleLabel}</span><span aria-hidden="true">·</span><span>{row.ratio}</span>
          </span>
          <span className="history-card-date">{dateLabel}</span>
          {row.status === 'failed' && (
            <span className="history-refunded"><span aria-hidden="true">↩</span>{t('history.refunded')}</span>
          )}
        </span>
      </button>

      {row.status === 'succeeded' && imageError && (
        <div className="history-card-error" role="status">
          <span>{t('history.imageMissing')}</span>
          <button type="button" onClick={onRetryImage}>{t('common.retry')}</button>
        </div>
      )}
    </article>
  );
}
