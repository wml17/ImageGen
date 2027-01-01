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
  user_id: string;
  client_request_id: string;
  request_fingerprint: string;
  status: GenerationStatus;
  image_type: GenerationInput['imageType'];
  ratio: GenerationInput['ratio'];
  style: GenerationInput['style'];
  scene: GenerationInput['scene'];
  whitespace: GenerationInput['whitespace'];
  subject: string;
  supplement: string;
  prompt_locale: Locale;
  prompt: string;
  prompt_version: string;
  reserved_credits: number;
  provider_mode: 'mock' | 'live';
  provider_job_id: string | null;
  attempt_count: number;
  lease_expires_at: string | null;
  error_code: string | null;
  result_path: string | null;
  result_mime: string | null;
  result_width: number | null;
  result_height: number | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface CreditAccount {
  user_id: string;
  balance: number;
  updated_at: string;
}
