import { useCallback, useEffect, useId, useMemo, useReducer, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_INPUT,
  OPTIONS,
  validateGenerationInput,
  type FieldName,
  type GenerationInput,
} from '../../supabase/functions/_shared/prompt-core/index.ts';
import { useAuth } from '../auth/AuthProvider';
import { useCredits } from '../credits/CreditsProvider';
import { useI18n } from '../i18n/I18nProvider';
import { ApiError, generateImage, getGeneration, signImageUrl } from '../lib/api';
import { claimGuestDraft, loadDraft, saveDraft } from './draft';
import { ChoiceGroup } from './ChoiceGroup';
import { PromptPreview } from './PromptPreview';
import { ResultStage } from './ResultStage';
import {
  createInitialStudioState,
  studioReducer,
  type SubmissionSnapshot,
  type StudioAction,
} from './studioReducer';
import './studio.css';

function readInitialInput(userId: string | null): GenerationInput {
  return (userId ? loadDraft(userId) : loadDraft()) ?? { ...DEFAULT_INPUT };
}

function localizedOptions(items: readonly { id: string; zh: string; en: string }[], locale: 'zh' | 'en') {
  return items.map((item) => ({ id: item.id, label: locale === 'zh' ? item.zh : item.en }));
}

function errorMessageKey(code: string | undefined, field: FieldName): Parameters<ReturnType<typeof useI18n>['t']>[0] {
  if (code === 'SUBJECT_REQUIRED') return 'studio.errorSubjectRequired';
  if (code === 'SUBJECT_TOO_LONG') return 'studio.errorSubjectTooLong';
  if (code === 'SUPPLEMENT_TOO_LONG') return 'studio.errorSupplementTooLong';
  if (field === 'subject' && code === 'INVALID_TYPE') return 'studio.errorSubjectRequired';
  return 'studio.errorInvalidOption';
}

const FIELD_ORDER: readonly FieldName[] = [
  'imageType',
  'ratio',
  'style',
  'scene',
  'whitespace',
  'subject',
  'supplement',
];

export function StudioPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { balance, syncBalance, refresh, openUpgrade } = useCredits();
  const navigate = useNavigate();

  const userId = user?.id ?? null;
  const [state, dispatch] = useReducer(
    studioReducer,
    readInitialInput(userId),
    createInitialStudioState,
  );

  const stateRef = useRef(state);
  const userRef = useRef(user);
  const lastUserIdRef = useRef<string | null>(null);
  const subjectRef = useRef<HTMLTextAreaElement>(null);
  const supplementRef = useRef<HTMLTextAreaElement>(null);
  const subjectId = useId();
  const supplementId = useId();

  stateRef.current = state;
  userRef.current = user;

  useEffect(() => {
    if (lastUserIdRef.current === userId) return;
    lastUserIdRef.current = userId;

    const input = userId
      ? (claimGuestDraft(userId) ?? loadDraft(userId) ?? { ...DEFAULT_INPUT })
      : (loadDraft() ?? { ...DEFAULT_INPUT });

    // Replace even when the next owner has no draft. Keeping the previous
    // account's state here would leak it into the next account's saved draft.
    stateRef.current = { ...stateRef.current, input, errors: {} };
    dispatch({ type: 'REPLACE_INPUT', input });
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => saveDraft(state.input, userId ?? undefined), 250);
    return () => window.clearTimeout(timer);
  }, [state.input, userId]);

  useEffect(
    () => () => {
      saveDraft(stateRef.current.input, userRef.current?.id);
    },
    [],
  );

  const focusField = useCallback((field: FieldName) => {
    if (field === 'subject') {
      subjectRef.current?.focus();
      return;
    }
    if (field === 'supplement') {
      supplementRef.current?.focus();
      return;
    }
    document.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus();
  }, []);

  const submitGeneration = useCallback(
    async (submission: SubmissionSnapshot) => {
      const { requestId, input, locale: submissionLocale } = submission;
      dispatch({
        type: 'SUBMIT_STARTED',
        requestId,
        input,
        locale: submissionLocale,
      });

      try {
        // Replays of an outstanding request id must keep the exact original
        // locale and normalized input: both participate in the server's
        // request fingerprint, which is independent of later UI language
        // changes.
        const response = await generateImage({
          clientRequestId: requestId,
          locale: submissionLocale,
          input,
        });

        if (typeof response.balance === 'number') syncBalance(response.balance);

        if (response.status === 'succeeded') {
          dispatch({ type: 'SUCCEEDED', response });
          return;
        }

        if (response.status === 'failed') {
          dispatch({ type: 'FAILED', code: response.code ?? 'FAILED_REFUNDED', terminal: true });
          void refresh();
          return;
        }

        dispatch({
          type: 'POLL_STARTED',
          generationId: response.generationId,
          prompt: response.prompt ?? null,
        });
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.code === 'INSUFFICIENT_CREDITS') {
            syncBalance(0);
            openUpgrade('insufficient');
            dispatch({ type: 'RESET_TASK' });
            return;
          }

          if (error.code === 'UNAUTHENTICATED') {
            dispatch({ type: 'RESET_TASK' });
            navigate('/login', { state: { from: '/studio' } });
            return;
          }

          // A validation rejection proves that no task was reserved. Network,
          // timeout, rate-limit and server errors remain uncertain: retain the
          // request id so every retry is idempotent on the server.
          if (error.status === 400) {
            dispatch({ type: 'FAILED', code: 'GENERIC_FAILURE', terminal: true });
            return;
          }
          dispatch({ type: 'FAILED', code: 'NETWORK_ERROR', terminal: false });
          return;
        }

        // An unexpected exception is not proof that the server did not create
        // or finish the task. Keep the same request id and require an explicit
        // idempotent retry instead of silently starting a second charged task.
        dispatch({ type: 'FAILED', code: 'NETWORK_ERROR', terminal: false });
      }
    },
    [navigate, openUpgrade, refresh, syncBalance],
  );

  const handleGenerate = useCallback(() => {
    const validation = validateGenerationInput(state.input);

    if (!validation.ok) {
      dispatch({ type: 'SET_ERRORS', errors: validation.errors });
      const first = FIELD_ORDER.find((field) => validation.errors[field]);
      if (first) focusField(first);
      return;
    }

    if (!user) {
      saveDraft(validation.value);
      navigate('/login', { state: { from: '/studio' } });
      return;
    }

    // An outstanding request id represents a task that may already own the
    // last reserved credit. Retrying it is idempotent and must not be blocked
    // by a stale zero balance in this browser.
    if (balance === 0 && !state.task.requestId) {
      openUpgrade('insufficient');
      return;
    }

    const storedSubmission =
      state.submission?.requestId === state.task.requestId ? state.submission : null;
    const requestId = storedSubmission?.requestId ?? state.task.requestId ?? crypto.randomUUID();
    const submission: SubmissionSnapshot = storedSubmission ?? {
      requestId,
      input: { ...validation.value },
      locale,
    };
    void submitGeneration(submission);
  }, [
    balance,
    focusField,
    locale,
    navigate,
    openUpgrade,
    state.input,
    state.submission,
    state.task.requestId,
    submitGeneration,
    user,
  ]);

  useEffect(() => {
    if (state.task.phase !== 'polling' || !state.task.generationId) return;

    let disposed = false;
    let timer: number | undefined;
    const generationId = state.task.generationId;

    const tick = async () => {
      try {
        const row = await getGeneration(generationId);
        if (disposed) return;

        if (row.status === 'succeeded') {
          try {
            const signed = await signImageUrl(row.id);
            if (disposed) return;
            dispatch({
              type: 'SUCCEEDED',
              response: {
                generationId: row.id,
                status: 'succeeded',
                prompt: row.prompt,
                result: {
                  url: signed.url,
                  width: row.result_width ?? 0,
                  height: row.result_height ?? 0,
                  mime: row.result_mime ?? 'image/svg+xml',
                },
              },
            });
            return;
          } catch {
            // The task already succeeded and was charged. A transient signing
            // failure must not turn it into a false terminal generation failure.
            if (!disposed) timer = window.setTimeout(tick, 2000);
            return;
          }
        }

        if (row.status === 'failed') {
          dispatch({ type: 'FAILED', code: row.error_code ?? 'FAILED_REFUNDED', terminal: true });
          void refresh();
          return;
        }

        timer = window.setTimeout(tick, 2000);
      } catch {
        if (disposed) return;
        // Reading a task can fail transiently after the server has already
        // reserved a credit. Keep polling the same generation id; only the
        // persisted terminal row may clear task identity or trigger a refund.
        timer = window.setTimeout(tick, 2000);
      }
    };

    void tick();

    return () => {
      disposed = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [refresh, state.task.generationId, state.task.phase]);

  const reloadResult = useCallback(async () => {
    if (!state.task.generationId) return;
    try {
      const signed = await signImageUrl(state.task.generationId);
      const current = state.task.result;
      dispatch({
        type: 'SUCCEEDED',
        response: {
          generationId: state.task.generationId,
          status: 'succeeded',
          prompt: state.task.prompt ?? '',
          result: {
            url: signed.url,
            width: current?.width ?? 0,
            height: current?.height ?? 0,
            mime: current?.mime ?? 'image/svg+xml',
          },
        },
      });
    } catch {
      // Keep the visible retry affordance when the signed URL cannot refresh.
    }
  }, [state.task.generationId, state.task.prompt, state.task.result]);

  const busy = state.task.phase === 'submitting' || state.task.phase === 'polling';
  const locked =
    busy || (state.task.phase === 'failed' && state.task.requestId !== null);
  const buttonText = busy
    ? t('studio.generating')
    : state.task.errorCode === 'NETWORK_ERROR'
      ? t('studio.retryGenerate')
      : t('studio.generateWithCost');

  const choiceProps = useMemo(
    () => ({
      imageType: {
        legend: t('studio.imageType'),
        options: localizedOptions(OPTIONS.imageType, locale),
      },
      ratio: {
        legend: t('studio.ratio'),
        options: localizedOptions(OPTIONS.ratio, locale),
      },
      style: {
        legend: t('studio.style'),
        options: localizedOptions(OPTIONS.style, locale),
      },
      scene: {
        legend: t('studio.scene'),
        options: localizedOptions(OPTIONS.scene, locale),
      },
      whitespace: {
        legend: t('studio.whitespace'),
        options: localizedOptions(OPTIONS.whitespace, locale),
      },
    }),
    [locale, t],
  );

  const setField = (field: keyof GenerationInput) => (value: string) =>
    dispatch({ type: 'SET_FIELD', field, value } satisfies StudioAction);

  const subjectLength = [...state.input.subject].length;
  const supplementLength = [...state.input.supplement].length;
  const subjectCountId = `${subjectId}-count`;
  const supplementCountId = `${supplementId}-count`;

  return (
    <main id="main-content" className="studio-page">
      <div className="studio-container">
        <header className="studio-header">
          <div>
            <p className="studio-eyebrow">{t('studio.eyebrow')}</p>
            <h1>{t('studio.title')}</h1>
            <p className="studio-subtitle">{t('studio.subtitle')}</p>
          </div>
          <div className="studio-header-badges">
            <span className="demo-badge">{t('common.demoMode')}</span>
            <span className="studio-note">{t('auth.signUpSubtitle')}</span>
          </div>
        </header>

        <div className="studio-grid">
          <form className="studio-form" onSubmit={(event) => event.preventDefault()}>
            <div className="form-heading">
              <h2>{t('studio.formStep')}</h2>
            </div>

            <ChoiceGroup
              name="imageType"
              legend={choiceProps.imageType.legend}
              value={state.input.imageType}
              options={choiceProps.imageType.options}
              onChange={setField('imageType')}
              disabled={locked}
              requiredMark={t('studio.required')}
              error={state.errors.imageType ? t(errorMessageKey(state.errors.imageType, 'imageType')) : undefined}
            />

            <ChoiceGroup
              name="ratio"
              legend={choiceProps.ratio.legend}
              value={state.input.ratio}
              options={choiceProps.ratio.options}
              onChange={setField('ratio')}
              disabled={locked}
              requiredMark={t('studio.required')}
              ratio
              error={state.errors.ratio ? t(errorMessageKey(state.errors.ratio, 'ratio')) : undefined}
            />

            <ChoiceGroup
              name="style"
              legend={choiceProps.style.legend}
              value={state.input.style}
              options={choiceProps.style.options}
              onChange={setField('style')}
              disabled={locked}
              requiredMark={t('studio.singleSelect')}
              error={state.errors.style ? t(errorMessageKey(state.errors.style, 'style')) : undefined}
            />

            <ChoiceGroup
              name="scene"
              legend={choiceProps.scene.legend}
              value={state.input.scene}
              options={choiceProps.scene.options}
              onChange={setField('scene')}
              disabled={locked}
              requiredMark={t('studio.singleSelect')}
              error={state.errors.scene ? t(errorMessageKey(state.errors.scene, 'scene')) : undefined}
            />

            <ChoiceGroup
              name="whitespace"
              legend={choiceProps.whitespace.legend}
              value={state.input.whitespace}
              options={choiceProps.whitespace.options}
              onChange={setField('whitespace')}
              disabled={locked}
              requiredMark={t('studio.singleSelect')}
              error={state.errors.whitespace ? t(errorMessageKey(state.errors.whitespace, 'whitespace')) : undefined}
            />

            <div className="field-block">
              <label htmlFor={subjectId}>{t('studio.subject')}</label>
              <span className="field-meta">
                <span className="field-required">{t('studio.subjectRequiredMark')}</span>
                <span className="field-count" id={subjectCountId}>{t('studio.characterCount', { count: subjectLength, max: 300 })}</span>
              </span>
              <textarea
                id={subjectId}
                ref={subjectRef}
                rows={3}
                value={state.input.subject}
                disabled={locked}
                placeholder={t('studio.subjectPlaceholder')}
                aria-describedby={`${subjectCountId}${state.errors.subject ? ` ${subjectId}-error` : ''}`}
                aria-invalid={state.errors.subject ? true : undefined}
                onChange={(event) =>
                  setField('subject')([...event.target.value].slice(0, 300).join(''))
                }
              />
              {state.errors.subject && (
                <p className="field-error" id={`${subjectId}-error`} role="alert">
                  {t(errorMessageKey(state.errors.subject, 'subject'))}
                </p>
              )}
            </div>

            <div className="field-block">
              <label htmlFor={supplementId}>{t('studio.supplement')}</label>
              <span className="field-meta">
                <span>{t('studio.optional')}</span>
                <span className="field-count" id={supplementCountId}>{t('studio.characterCount', { count: supplementLength, max: 500 })}</span>
              </span>
              <textarea
                id={supplementId}
                ref={supplementRef}
                rows={3}
                value={state.input.supplement}
                disabled={locked}
                placeholder={t('studio.supplementPlaceholder')}
                aria-describedby={`${supplementCountId}${state.errors.supplement ? ` ${supplementId}-error` : ''}`}
                aria-invalid={state.errors.supplement ? true : undefined}
                onChange={(event) =>
                  setField('supplement')([...event.target.value].slice(0, 500).join(''))
                }
              />
              {state.errors.supplement && (
                <p className="field-error" id={`${supplementId}-error`} role="alert">
                  {t(errorMessageKey(state.errors.supplement, 'supplement'))}
                </p>
              )}
            </div>
          </form>

          <aside className="studio-stage-panel">
            <ResultStage
              input={state.input}
              locale={locale}
              task={state.task}
              onReloadResult={reloadResult}
            />
            <PromptPreview
              input={state.input}
              locale={locale}
              serverPrompt={state.task.prompt}
            />
            <div className="studio-actions">
              <div className="studio-cost">
                <span>{t('studio.costLine')}</span>
                <span>{t('studio.refundNote')}</span>
              </div>
              <button className="generate-button" type="button" disabled={busy} onClick={handleGenerate}>
                {buttonText}
              </button>
            </div>
          </aside>
        </div>
      </div>

      <div className="studio-mobile-bar">
        <div className="studio-mobile-balance">
          {user ? (
            balance === null ? t('credits.balanceUnavailable') : t('common.credits', { count: balance })
          ) : (
            t('studio.errorLoginToGenerate')
          )}
        </div>
        <button className="generate-button" type="button" disabled={busy} onClick={handleGenerate}>
          {buttonText}
        </button>
      </div>
    </main>
  );
}
