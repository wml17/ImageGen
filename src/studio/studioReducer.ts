import type {
  FieldName,
  GenerationInput,
  Locale,
  ValidationErrorCode,
} from '../../supabase/functions/_shared/prompt-core/index.ts';
import type { GenerateResponse, GenerationResult } from '../lib/types';

export type StudioTaskPhase = 'idle' | 'submitting' | 'polling' | 'succeeded' | 'failed';

export interface StudioTask {
  phase: StudioTaskPhase;
  requestId: string | null;
  generationId: string | null;
  prompt: string | null;
  result: GenerationResult | null;
  errorCode: string | null;
}

export interface StudioState {
  input: GenerationInput;
  task: StudioTask;
  errors: Partial<Record<FieldName, ValidationErrorCode>>;
  // Frozen request payload for an outstanding idempotency key. Retries must
  // replay exactly these values even if the surrounding UI language changes.
  submission: SubmissionSnapshot | null;
}

export interface SubmissionSnapshot {
  requestId: string;
  input: GenerationInput;
  locale: Locale;
}

export type StudioAction =
  | { type: 'SET_FIELD'; field: keyof GenerationInput; value: string }
  | { type: 'REPLACE_INPUT'; input: GenerationInput }
  | { type: 'SET_ERRORS'; errors: Partial<Record<FieldName, ValidationErrorCode>> }
  | { type: 'SUBMIT_STARTED'; requestId: string; input: GenerationInput; locale: Locale }
  | { type: 'POLL_STARTED'; generationId: string; prompt: string | null }
  | { type: 'SUCCEEDED'; response: GenerateResponse }
  | { type: 'FAILED'; code: string; terminal: boolean }
  | { type: 'RESET_TASK' };

const IDLE_TASK: StudioTask = {
  phase: 'idle',
  requestId: null,
  generationId: null,
  prompt: null,
  result: null,
  errorCode: null,
};

export function createInitialStudioState(input: GenerationInput): StudioState {
  return {
    input,
    task: IDLE_TASK,
    errors: {},
    submission: null,
  };
}

function clearFieldError(
  errors: Partial<Record<FieldName, ValidationErrorCode>>,
  field: FieldName,
): Partial<Record<FieldName, ValidationErrorCode>> {
  if (!(field in errors)) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'SET_FIELD': {
      // A completed task describes an older snapshot of the form. Once the
      // user edits any field, return to the live preview so an old image or
      // server prompt can never be shown with the new options. Tasks that are
      // still outstanding (including an uncertain network result) stay locked.
      const terminalTask =
        state.task.phase === 'succeeded' ||
        (state.task.phase === 'failed' && state.task.requestId === null);
      return {
        ...state,
        input: { ...state.input, [action.field]: action.value },
        errors: clearFieldError(state.errors, action.field),
        task: terminalTask ? IDLE_TASK : state.task,
      };
    }

    case 'REPLACE_INPUT':
      return {
        ...state,
        input: action.input,
        task: IDLE_TASK,
        errors: {},
        submission: null,
      };

    case 'SET_ERRORS':
      return { ...state, errors: action.errors };

    case 'SUBMIT_STARTED':
      return {
        ...state,
        errors: {},
        submission: {
          requestId: action.requestId,
          input: { ...action.input },
          locale: action.locale,
        },
        task: {
          phase: 'submitting',
          requestId: action.requestId,
          generationId: null,
          prompt: null,
          result: null,
          errorCode: null,
        },
      };

    case 'POLL_STARTED':
      return {
        ...state,
        task: {
          ...state.task,
          phase: 'polling',
          generationId: action.generationId,
          prompt: action.prompt ?? state.task.prompt,
        },
      };

    case 'SUCCEEDED':
      return {
        ...state,
        submission: null,
        task: {
          phase: 'succeeded',
          requestId: null,
          generationId: action.response.generationId ?? state.task.generationId,
          prompt: action.response.prompt ?? state.task.prompt,
          result: action.response.result ?? null,
          errorCode: null,
        },
      };

    case 'FAILED':
      return {
        ...state,
        submission: action.terminal ? null : state.submission,
        task: {
          phase: 'failed',
          requestId: action.terminal ? null : state.task.requestId,
          generationId: action.terminal ? null : state.task.generationId,
          prompt: action.terminal ? null : state.task.prompt,
          result: null,
          errorCode: action.code,
        },
      };

    case 'RESET_TASK':
      return { ...state, task: IDLE_TASK, submission: null };

    default:
      return state;
  }
}
