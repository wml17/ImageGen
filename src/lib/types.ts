import type {
  GenerationInput,
  Locale,
} from '../../supabase/functions/_shared/prompt-core/index.ts';

export type GenerationStatus = 'pending' | 'processing' | 'succeeded' | 'failed';

export interface GenerateRequest {
  clientRequestId: string;
  locale: Locale;
  input: GenerationInput;
}

export interface GenerationResult {
  url: string;
  width: number;
  height: number;
  mime: string;
}

export interface GenerateResponse {
  generationId: string;
  status: GenerationStatus;
  prompt: string;
  balance?: number;
  code?: string;
  errorCode?: string;
  result?: GenerationResult;
}

/**
 * Shape returned by the generations table under RLS. The database keeps
 * snake_case while Edge Function payloads use camelCase.
 */
export interface GenerationRow {
  id: string;
  status: GenerationStatus;
  image_type: GenerationInput['imageType'];
  ratio: GenerationInput['ratio'];
  style: GenerationInput['style'];
  scene: GenerationInput['scene'];
  whitespace: GenerationInput['whitespace'];
  subject: string;
  supplement: string;
  prompt: string;
  prompt_version: string;
  error_code: string | null;
  result_mime: string | null;
  result_width: number | null;
  result_height: number | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

/** Columns safe and necessary for the authenticated browser client. */
export const GENERATION_PUBLIC_COLUMNS = [
  'id',
  'status',
  'image_type',
  'ratio',
  'style',
  'scene',
  'whitespace',
  'subject',
  'supplement',
  'prompt',
  'prompt_version',
  'error_code',
  'result_mime',
  'result_width',
  'result_height',
  'created_at',
  'started_at',
  'finished_at',
].join(', ');

export interface CreditAccount {
  user_id: string;
  balance: number;
  updated_at: string;
}
