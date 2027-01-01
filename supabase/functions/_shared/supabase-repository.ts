import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type {
  BuiltPrompt,
  NormalizedGenerationInput,
} from './prompt-core/index.ts';
import type {
  GenerationRecord,
  GenerationRepository,
  ImageStorage,
  ReserveResult,
} from './generation-service.ts';
import { toPublicSignedUrl } from './public-url.ts';

interface RpcRecord {
  id: string;
  user_id: string;
  status: GenerationRecord['status'];
  image_type: string;
  ratio: string;
  style: string;
  scene: string;
  whitespace: string;
  subject: string;
  supplement: string;
  prompt_locale: 'zh' | 'en';
  prompt: string;
  prompt_version: string;
  provider_mode: 'mock' | 'live';
  error_code?: string;
  result_path?: string;
  result_mime?: string;
  result_width?: number;
  result_height?: number;
}

interface RpcResult {
  ok: boolean;
  error_code?: string;
  balance?: number;
  replayed?: boolean;
  claimed?: boolean;
  record?: RpcRecord;
}

function asRpcResult(value: unknown): RpcResult {
  if (typeof value !== 'object' || value === null) {
    throw new Error('SUPABASE_BAD_RESPONSE');
  }
  return value as RpcResult;
}

function toRecord(record: RpcRecord | undefined, balance?: number): GenerationRecord {
  if (!record) throw new Error('SUPABASE_BAD_RESPONSE');
  return {
    id: record.id,
    userId: record.user_id,
    status: record.status,
    imageType: record.image_type as GenerationRecord['imageType'],
    ratio: record.ratio as GenerationRecord['ratio'],
    style: record.style as GenerationRecord['style'],
    scene: record.scene as GenerationRecord['scene'],
    whitespace: record.whitespace as GenerationRecord['whitespace'],
    subject: record.subject,
    supplement: record.supplement,
    promptLocale: record.prompt_locale,
    prompt: record.prompt,
    promptVersion: record.prompt_version,
    providerMode: record.provider_mode,
    balance,
    errorCode: record.error_code,
    result: record.result_mime
      ? { width: record.result_width ?? 0, height: record.result_height ?? 0, mime: record.result_mime }
      : undefined,
  };
}

function throwSupabase(error: { message?: string } | null): never {
  throw new Error(error?.message ? 'SUPABASE_ERROR' : 'SUPABASE_ERROR');
}

export class SupabaseGenerationRepository implements GenerationRepository {
  constructor(private readonly service: SupabaseClient) {}

  async reserve(args: {
    userId: string;
    clientRequestId: string;
    fingerprint: string;
    input: NormalizedGenerationInput;
    prompt: BuiltPrompt;
    providerMode: 'mock' | 'live';
  }): Promise<ReserveResult> {
    const { data, error } = await this.service.rpc('reserve_generation', {
      p_user_id: args.userId,
      p_client_request_id: args.clientRequestId,
      p_request_fingerprint: args.fingerprint,
      p_input: {
        imageType: args.input.imageType,
        ratio: args.input.ratio,
        style: args.input.style,
        scene: args.input.scene,
        whitespace: args.input.whitespace,
        subject: args.input.subject,
        supplement: args.input.supplement,
      },
      p_prompt: args.prompt.text,
      p_prompt_locale: args.prompt.locale,
      p_prompt_version: args.prompt.version,
      p_provider_mode: args.providerMode,
    });
    if (error) throwSupabase(error);
    const result = asRpcResult(data);
    if (!result.ok) {
      return {
        ok: false,
        errorCode: result.error_code === 'INSUFFICIENT_CREDITS' ? 'INSUFFICIENT_CREDITS' : 'IDEMPOTENCY_CONFLICT',
      };
    }
    return { ok: true, record: toRecord(result.record, result.balance), replayed: Boolean(result.replayed) };
  }

  async claim(id: string): Promise<{ claimed: boolean; record: GenerationRecord }> {
    const { data, error } = await this.service.rpc('claim_generation', {
      p_generation_id: id,
      p_lease_seconds: 120,
    });
    if (error) throwSupabase(error);
    const result = asRpcResult(data);
    return { claimed: Boolean(result.claimed), record: toRecord(result.record, result.balance) };
  }

  async complete(
    id: string,
    result: { path: string; mime: string; width: number; height: number; providerJobId: string },
  ): Promise<GenerationRecord> {
    const { data, error } = await this.service.rpc('finalize_generation_success', {
      p_generation_id: id,
      p_result_path: result.path,
      p_result_mime: result.mime,
      p_result_width: result.width,
      p_result_height: result.height,
      p_provider_job_id: result.providerJobId,
    });
    if (error) throwSupabase(error);
    const payload = asRpcResult(data);
    return toRecord(payload.record, payload.balance);
  }

  async fail(id: string, errorCode: string): Promise<GenerationRecord> {
    const { data, error } = await this.service.rpc('fail_and_refund_generation', {
      p_generation_id: id,
      p_error_code: errorCode,
    });
    if (error) throwSupabase(error);
    const payload = asRpcResult(data);
    return toRecord(payload.record, payload.balance);
  }
}

export class SupabaseImageStorage implements ImageStorage {
  constructor(
    private readonly service: SupabaseClient,
    private readonly publicBaseUrl?: string,
  ) {}

  async upload(path: string, bytes: Uint8Array, mime: string): Promise<void> {
    const { error } = await this.service.storage
      .from('generations')
      .upload(path, bytes, { contentType: mime, upsert: false });
    if (error) throwSupabase(error);
  }

  async signedUrl(path: string, download: boolean): Promise<string> {
    const { data, error } = await this.service.storage
      .from('generations')
      .createSignedUrl(path, 600, { download });
    if (error || !data?.signedUrl) throwSupabase(error);
    return this.publicBaseUrl ? toPublicSignedUrl(data.signedUrl, this.publicBaseUrl) : data.signedUrl;
  }
}
