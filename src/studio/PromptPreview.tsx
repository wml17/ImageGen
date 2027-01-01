import { useEffect, useRef, useState } from 'react';
import {
  buildPrompt,
  type GenerationInput,
  type Locale,
} from '../../supabase/functions/_shared/prompt-core/index.ts';
import { useI18n } from '../i18n/I18nProvider';

interface PromptPreviewProps {
  input: GenerationInput;
  locale: Locale;
  serverPrompt: string | null;
}

type CopyState = 'idle' | 'copied' | 'failed';

function previewInput(input: GenerationInput, locale: Locale): GenerationInput {
  const subject = input.subject.trim();
  const fallback = locale === 'zh' ? '[你的主体]' : '[your subject]';

  return {
    ...input,
    subject: subject || fallback,
    supplement: input.supplement.trim(),
  };
}

export function PromptPreview({ input, locale, serverPrompt }: PromptPreviewProps) {
  const { t } = useI18n();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [collapsed, setCollapsed] = useState(false);
  const text = serverPrompt ?? buildPrompt(previewInput(input, locale), locale).text;

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState('copied');
    } catch {
      const node = textRef.current;
      if (node) {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(node);
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      setCopyState('failed');
    }
  };

  return (
    <section className="prompt-preview" data-testid="prompt-preview" aria-labelledby="prompt-title">
      <div className="prompt-preview-head">
        <h2 id="prompt-title" className="prompt-preview-title">
          {t('studio.previewEyebrow')} · {serverPrompt ? t('studio.previewServer') : t('studio.previewLive')}
        </h2>
        <div className="prompt-preview-actions">
          <button
            className="prompt-copy"
            type="button"
            onClick={copy}
            aria-label={t('studio.previewCopy')}
          >
            {copyState === 'copied'
              ? t('studio.previewCopied')
              : t('studio.previewCopy')}
          </button>
          <button
            className="prompt-toggle"
            type="button"
            aria-expanded={!collapsed}
            aria-controls="prompt-preview-text"
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? t('studio.previewExpand') : t('studio.previewCollapse')}
          </button>
        </div>
      </div>
      {!collapsed && (
        <p className="prompt-text" id="prompt-preview-text" ref={textRef} aria-live="polite">
          {text}
        </p>
      )}
      {copyState === 'failed' && (
        <p className="prompt-note" role="status">
          {t('studio.previewCopyFailed')}
        </p>
      )}
    </section>
  );
}
