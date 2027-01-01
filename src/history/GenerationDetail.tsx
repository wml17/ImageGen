import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { OPTIONS } from '../../supabase/functions/_shared/prompt-core/index.ts';
import { useI18n } from '../i18n/I18nProvider';
import { signImageUrl } from '../lib/api';
import { formatHistoryDate, optionLabel } from './format';
import type { HistoryItem } from './types';

interface GenerationDetailProps {
  row: HistoryItem;
  imageUrl?: string;
  imageLoading: boolean;
  imageError: boolean;
  onClose: () => void;
  onRetryImage: () => void;
}

function downloadExtension(mime: string | null): string {
  switch (mime) {
    case 'image/svg+xml': return 'svg';
    case 'image/jpeg': return 'jpg';
    case 'image/webp': return 'webp';
    case 'image/png': return 'png';
    default: return 'bin';
  }
}

export function GenerationDetail({
  row,
  imageUrl,
  imageLoading,
  imageError,
  onClose,
  onRetryImage,
}: GenerationDetailProps) {
  const { locale, t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const previousOverflowRef = useRef('');
  const [downloadState, setDownloadState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');

  useEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    titleRef.current?.focus();

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = previousOverflowRef.current;
      const target = restoreFocusRef.current;
      if (target?.isConnected) target.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  useEffect(() => {
    setDownloadState('idle');
  }, [row.id, row.status]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? [],
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleOverlay = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(row.prompt);
      setCopyState('copied');
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      const prompt = dialogRef.current?.querySelector('.history-detail-prompt-text');
      if (prompt && selection) {
        range.selectNodeContents(prompt);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  };

  const download = async () => {
    if (row.status !== 'succeeded' || downloadState === 'loading') return;
    setDownloadState('loading');
    try {
      const { url } = await signImageUrl(row.id, true);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `inkglow-${row.id}.${downloadExtension(row.resultMime)}`;
      anchor.rel = 'noopener';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setDownloadState('idle');
    } catch {
      setDownloadState('error');
    }
  };

  const imageAlt = t('studio.stageResultAlt', { subject: row.subject });
  const ratioAspect = row.ratio.replace(':', ' / ');
  const options = [
    [t('studio.imageType'), optionLabel(OPTIONS.imageType, row.imageType, locale)],
    [t('studio.ratio'), row.ratio],
    [t('studio.style'), optionLabel(OPTIONS.style, row.style, locale)],
    [t('studio.scene'), optionLabel(OPTIONS.scene, row.scene, locale)],
    [t('studio.whitespace'), optionLabel(OPTIONS.whitespace, row.whitespace, locale)],
  ] as const;
  const isActive = row.status === 'pending' || row.status === 'processing';

  const content = (
    <div className="history-detail-overlay" onMouseDown={handleOverlay}>
      <div
        className={`history-detail is-${row.status}`}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <header className="history-detail-head">
          <div>
            <span className="history-detail-kicker">{row.ratio} · {optionLabel(OPTIONS.style, row.style, locale)}</span>
            <h2 id={titleId} ref={titleRef} tabIndex={-1}>{t('history.detailTitle')}</h2>
          </div>
          <button className="history-detail-close" type="button" onClick={onClose} aria-label={t('history.detailClose')}>
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div className="history-detail-body" role="region" aria-label={t('history.detailTitle')} tabIndex={0}>
          <section className="history-detail-visual" aria-label={imageAlt}>
            {row.status === 'succeeded' && (
              imageError ? (
                <div className="history-detail-image-state" role="status">
                  <span aria-hidden="true">◇</span><p>{t('history.imageMissing')}</p>
                  <button type="button" onClick={onRetryImage}>{t('common.retry')}</button>
                </div>
              ) : imageUrl ? (
                <img className="history-detail-image" src={imageUrl} alt={imageAlt} width={row.resultWidth ?? undefined} height={row.resultHeight ?? undefined} />
              ) : (
                <div className="history-detail-image-state" role="status">
                  <span className="history-detail-spinner" aria-hidden="true">✦</span><p>{imageLoading ? t('history.signingImage') : t('history.signingImage')}</p>
                </div>
              )
            )}
            {row.status === 'failed' && (
              <div className="history-detail-image-state is-failed">
                <span aria-hidden="true">×</span><p>{t('history.statusFailed')}</p>
              </div>
            )}
            {isActive && (
              <div className="history-detail-image-state is-active" role="status">
                <span className="history-detail-spinner" aria-hidden="true">✦</span>
                <p>{row.status === 'pending' ? t('history.statusPending') : t('history.statusProcessing')}</p>
              </div>
            )}
            {row.status !== 'succeeded' && (
              <span className="history-detail-ratio-outline" style={{ aspectRatio: ratioAspect }} aria-hidden="true" />
            )}
          </section>

          <section className="history-detail-info">
            <div className={`history-detail-status is-${row.status}`}>
              <span aria-hidden="true">{row.status === 'succeeded' ? '✓' : row.status === 'failed' ? '!' : '✦'}</span>
              <strong>{row.status === 'succeeded' ? t('history.statusSucceeded') : row.status === 'failed' ? t('history.statusFailed') : row.status === 'pending' ? t('history.statusPending') : t('history.statusProcessing')}</strong>
            </div>

            <div className="history-detail-field">
              <h3>{t('history.detailSubject')}</h3><p>{row.subject}</p>
            </div>
            {row.supplement && (
              <div className="history-detail-field"><h3>{t('history.detailSupplement')}</h3><p>{row.supplement}</p></div>
            )}

            <div className="history-detail-field">
              <h3>{t('history.detailOptions')}</h3>
              <dl className="history-detail-options">
                {options.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            </div>

            <div className="history-detail-field history-detail-prompt">
              <div className="history-detail-prompt-head">
                <h3>{t('history.detailPrompt')}</h3>
                <button type="button" onClick={() => void copyPrompt()} aria-label={copyState === 'copied' ? t('history.promptCopied') : t('history.copyPrompt')}>
                  {copyState === 'copied' ? t('history.promptCopied') : t('history.copyPrompt')}
                </button>
              </div>
              <p className="history-detail-prompt-text" tabIndex={0}>{row.prompt}</p>
            </div>

            <dl className="history-detail-facts">
              <div><dt>{t('history.detailCreatedAt')}</dt><dd>{formatHistoryDate(row.createdAt, locale)}</dd></div>
              <div><dt>{t('history.detailTemplate')}</dt><dd>{row.promptVersion}</dd></div>
            </dl>

            {row.status === 'failed' && (
              <div className="history-detail-refund" role="status">
                <span aria-hidden="true">↩</span><strong>{t('history.refunded')}</strong>
                <p>{t('studio.errorFailedRefunded')}</p>
              </div>
            )}

            {row.status === 'succeeded' && (
              <div className="history-detail-download">
                <button type="button" onClick={() => void download()} disabled={downloadState === 'loading'} aria-busy={downloadState === 'loading'}>
                  {downloadState === 'loading' ? t('history.downloading') : t('history.downloadOriginal')}
                </button>
                {downloadState === 'error' && <p role="alert">{t('history.downloadFailed')}</p>}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
