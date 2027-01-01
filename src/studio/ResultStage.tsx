import { useEffect, useMemo, useState } from 'react';
import { renderDemoSvg } from '../../supabase/functions/_shared/provider.ts';
import {
  OPTIONS,
  buildPrompt,
  type GenerationInput,
  type Locale,
} from '../../supabase/functions/_shared/prompt-core/index.ts';
import { useI18n } from '../i18n/I18nProvider';
import type { StudioTask } from './studioReducer';

interface ResultStageProps {
  input: GenerationInput;
  locale: Locale;
  task: StudioTask;
  onReloadResult: () => void;
}

function errorKey(code: string | null): 'network' | 'refunded' | 'generic' {
  if (code === 'NETWORK_ERROR') return 'network';
  if (code === 'FAILED_REFUNDED' || code === 'PROVIDER_FAILED') return 'refunded';
  return 'generic';
}

function statusText(task: StudioTask, t: ReturnType<typeof useI18n>['t']): string {
  if (task.phase === 'submitting') return t('studio.statusSubmitting');
  if (task.phase === 'polling') return t('studio.statusProcessing');
  return t('studio.statusSucceeded');
}

export function ResultStage({ input, locale, task, onReloadResult }: ResultStageProps) {
  const { t } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);
  const demoUri = useMemo(() => {
    const svg = renderDemoSvg({ imageType: input.imageType, ratio: input.ratio });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [input.imageType, input.ratio]);

  useEffect(() => {
    setImageFailed(false);
  }, [task.result?.url]);

  const resolved = useMemo(() => {
    const fallbackSubject = locale === 'zh' ? '[你的主体]' : '[your subject]';
    return buildPrompt({ ...input, subject: input.subject.trim() || fallbackSubject }, locale);
  }, [input, locale]);

  const ratioLabel = input.ratio;
  const styleLabel =
    OPTIONS.style.find((item) => item.id === resolved.resolvedStyle)?.[locale] ?? resolved.resolvedStyle;
  const whitespaceLabel =
    OPTIONS.whitespace.find((item) => item.id === input.whitespace)?.[locale] ?? input.whitespace;

  const isBusy = task.phase === 'submitting' || task.phase === 'polling';

  return (
    <section className="result-stage" aria-label={t('studio.title')}>
      <div className={`stage-frame${isBusy ? ' is-busy' : ''}`}>
        {task.phase === 'succeeded' && task.result ? (
          imageFailed ? (
            <div className="stage-fallback" role="alert">
              <p>{t('studio.stageLoadFailed')}</p>
              <button type="button" onClick={onReloadResult}>
                {t('studio.stageRetry')}
              </button>
            </div>
          ) : (
            <img
              className="stage-result-image"
              src={task.result.url}
              width={task.result.width > 0 ? task.result.width : undefined}
              height={task.result.height > 0 ? task.result.height : undefined}
              style={
                task.result.width > 0 && task.result.height > 0
                  ? { aspectRatio: `${task.result.width} / ${task.result.height}` }
                  : undefined
              }
              alt={t('studio.stageResultAlt', { subject: input.subject })}
              onError={() => setImageFailed(true)}
            />
          )
        ) : (
          <img
            className="stage-demo-image"
            src={demoUri}
            alt={t('studio.stageAlt', { subject: input.subject.trim() || t('studio.previewSubjectPlaceholder') })}
          />
        )}

        <div className="stage-topline">
          <span className="stage-badge">
            {task.phase === 'succeeded' ? t('studio.stageResultLabel') : t('studio.stagePreviewLabel')}
          </span>
          {isBusy && (
            <span className="stage-status" role="status" aria-live="polite">
              {statusText(task, t)}
            </span>
          )}
        </div>

        {isBusy && <div className="stage-glow" aria-hidden="true" />}
      </div>

      <div className="stage-meta" data-testid="stage-meta" aria-label={t('studio.previewEyebrow')}>
        <span className="meta-chip">{ratioLabel}</span>
        <span className="meta-chip">{styleLabel}</span>
        <span className="meta-chip">{whitespaceLabel}</span>
      </div>

      {task.phase === 'failed' && (
        <p className="stage-error" role="alert">
          {t(
            errorKey(task.errorCode) === 'network'
              ? 'studio.errorNetwork'
              : errorKey(task.errorCode) === 'refunded'
                ? 'studio.errorFailedRefunded'
                : 'studio.errorGeneric',
          )}
        </p>
      )}
    </section>
  );
}
