import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUT } from '../../supabase/functions/_shared/prompt-core/index.ts';
import {
  createInitialStudioState,
  studioReducer,
  type StudioState,
} from './studioReducer';

function withErrors(state: StudioState): StudioState {
  return {
    ...state,
    errors: {
      subject: 'SUBJECT_REQUIRED',
      supplement: 'SUPPLEMENT_TOO_LONG',
    },
  };
}

function submitAction(
  requestId = '10000000-0000-0000-0000-000000000001',
  input = DEFAULT_INPUT,
  locale: 'zh' | 'en' = 'zh',
) {
  return { type: 'SUBMIT_STARTED' as const, requestId, input, locale };
}

describe('studioReducer', () => {
  it('SET_FIELD updates a field and clears only that field error', () => {
    const state = studioReducer(withErrors(createInitialStudioState(DEFAULT_INPUT)), {
      type: 'SET_FIELD',
      field: 'subject',
      value: '雨中的橘猫',
    });

    expect(state.input.subject).toBe('雨中的橘猫');
    expect(state.errors.subject).toBeUndefined();
    expect(state.errors.supplement).toBe('SUPPLEMENT_TOO_LONG');
  });

  it('SUBMIT_STARTED saves the request id and clears all errors', () => {
    const state = studioReducer(withErrors(createInitialStudioState(DEFAULT_INPUT)), submitAction());

    expect(state.task).toEqual({
      phase: 'submitting',
      requestId: '10000000-0000-0000-0000-000000000001',
      generationId: null,
      prompt: null,
      result: null,
      errorCode: null,
    });
    expect(state.errors).toEqual({});
    expect(state.submission).toEqual({
      requestId: '10000000-0000-0000-0000-000000000001',
      input: DEFAULT_INPUT,
      locale: 'zh',
    });
  });

  it('POLL_STARTED keeps the same request id and stores the generation id', () => {
    const base = studioReducer(createInitialStudioState(DEFAULT_INPUT), submitAction());
    const state = studioReducer(base, {
      type: 'POLL_STARTED',
      generationId: 'g-1',
      prompt: 'server prompt',
    });

    expect(state.task.phase).toBe('polling');
    expect(state.task.requestId).toBe('10000000-0000-0000-0000-000000000001');
    expect(state.task.generationId).toBe('g-1');
    expect(state.task.prompt).toBe('server prompt');
  });

  it('SUCCEEDED stores the result and clears the request id', () => {
    const state = studioReducer(createInitialStudioState(DEFAULT_INPUT), {
      type: 'SUCCEEDED',
      response: {
        generationId: 'g-1',
        status: 'succeeded',
        prompt: 'actual prompt',
        balance: 4,
        result: {
          url: 'https://signed/image',
          width: 1024,
          height: 1024,
          mime: 'image/svg+xml',
        },
      },
    });

    expect(state.task).toMatchObject({
      phase: 'succeeded',
      requestId: null,
      generationId: 'g-1',
      prompt: 'actual prompt',
      errorCode: null,
    });
    expect(state.task.result?.url).toBe('https://signed/image');
  });

  it('FAILED with terminal=true clears the request id; terminal=false retains it', () => {
    const network = studioReducer(
      {
        ...createInitialStudioState(DEFAULT_INPUT),
        task: {
          phase: 'submitting',
          requestId: '10000000-0000-0000-0000-000000000001',
          generationId: null,
          prompt: null,
          result: null,
          errorCode: null,
        },
      },
      {
        type: 'FAILED',
        code: 'NETWORK_ERROR',
        terminal: false,
      },
    );
    const terminal = studioReducer(
      {
        ...createInitialStudioState(DEFAULT_INPUT),
        task: {
          phase: 'polling',
          requestId: '10000000-0000-0000-0000-000000000001',
          generationId: 'g-1',
          prompt: null,
          result: null,
          errorCode: null,
        },
      },
      { type: 'FAILED', code: 'FAILED_REFUNDED', terminal: true },
    );

    expect(network.task.phase).toBe('failed');
    expect(network.task.requestId).toBe('10000000-0000-0000-0000-000000000001');
    expect(terminal.task.requestId).toBeNull();
    expect(terminal.task.errorCode).toBe('FAILED_REFUNDED');
  });

  it('RESET_TASK keeps the creative input and returns the task to idle', () => {
    const populated = studioReducer(createInitialStudioState(DEFAULT_INPUT), {
      type: 'SET_FIELD',
      field: 'subject',
      value: '一只猫',
    });
    const started = studioReducer(populated, submitAction(
      '10000000-0000-0000-0000-000000000001',
      { ...DEFAULT_INPUT, subject: '一只猫' },
    ));
    const reset = studioReducer(started, { type: 'RESET_TASK' });

    expect(reset.input.subject).toBe('一只猫');
    expect(reset.task).toMatchObject({ phase: 'idle', requestId: null, result: null });
    expect(reset.submission).toBeNull();
  });

  it('SET_FIELD invalidates a succeeded task so old results never mix with new input', () => {
    const succeeded = studioReducer(createInitialStudioState(DEFAULT_INPUT), {
      type: 'SUCCEEDED',
      response: {
        generationId: 'g-1',
        status: 'succeeded',
        prompt: 'actual prompt',
        result: {
          url: 'https://signed/image',
          width: 1024,
          height: 1024,
          mime: 'image/svg+xml',
        },
      },
    });

    const edited = studioReducer(succeeded, {
      type: 'SET_FIELD',
      field: 'style',
      value: 'watercolor',
    });

    expect(edited.input.style).toBe('watercolor');
    expect(edited.task).toEqual({
      phase: 'idle',
      requestId: null,
      generationId: null,
      prompt: null,
      result: null,
      errorCode: null,
    });
  });

  it('SET_FIELD invalidates a confirmed failure but never an uncertain outstanding request', () => {
    const confirmedFailure = studioReducer(createInitialStudioState(DEFAULT_INPUT), {
      type: 'FAILED',
      code: 'FAILED_REFUNDED',
      terminal: true,
    });
    const afterConfirmed = studioReducer(confirmedFailure, {
      type: 'SET_FIELD',
      field: 'subject',
      value: '新主体',
    });
    expect(afterConfirmed.task.phase).toBe('idle');

    const uncertain = studioReducer(
      studioReducer(createInitialStudioState(DEFAULT_INPUT), submitAction()),
      { type: 'FAILED', code: 'NETWORK_ERROR', terminal: false },
    );
    const afterUncertain = studioReducer(uncertain, {
      type: 'SET_FIELD',
      field: 'subject',
      value: '不应生效',
    });
    expect(afterUncertain.task).toBe(uncertain.task);
    expect(afterUncertain.task.requestId).toBe('10000000-0000-0000-0000-000000000001');
    expect(afterUncertain.submission).toBe(uncertain.submission);
  });

  it('freezes the original submission payload until a confirmed terminal state', () => {
    const original = { ...DEFAULT_INPUT, subject: '午夜雨伞', style: 'cinematic' as const };
    const started = studioReducer(
      createInitialStudioState(DEFAULT_INPUT),
      submitAction('10000000-0000-0000-0000-000000000009', original, 'zh'),
    );
    const uncertain = studioReducer(started, {
      type: 'FAILED',
      code: 'NETWORK_ERROR',
      terminal: false,
    });

    expect(uncertain.submission).toEqual({
      requestId: '10000000-0000-0000-0000-000000000009',
      input: original,
      locale: 'zh',
    });

    const failed = studioReducer(uncertain, {
      type: 'FAILED',
      code: 'FAILED_REFUNDED',
      terminal: true,
    });
    expect(failed.submission).toBeNull();
  });
});
