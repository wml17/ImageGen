import {
  buildPrompt,
  PROMPT_VERSION,
  validateGenerationInput,
} from './prompt-core/index.ts';
import type {
  BuiltPrompt,
  Locale,
  NormalizedGenerationInput,
} from './prompt-core/index.ts';
import type { ImageProvider, ProviderError } from './provider.ts';

export type GenerationStatus = 'pending' | 'processing' | 'succeeded' | 'failed';

export interface GenerationRecord {
  id: string;
  userId: string;
  status: GenerationStatus;
  imageType: NormalizedGenerationInput['imageType'];
  ratio: NormalizedGenerationInput['ratio'];
  style: NormalizedGenerationInput['style'];
  scene: NormalizedGenerationInput['scene'];
  whitespace: NormalizedGenerationInput['whitespace'];
  subject: string;
  supplement: string;
  promptLocale: Locale;
  prompt: string;
  promptVersion: string;
  providerMode: 'mock' | 'live';
  balance?: number;
  errorCode?: string;
  result?: { width: number; height: number; mime: string };
}

export type ReserveResult =
  | { ok: true; record: GenerationRecord; replayed: boolean }
  | { ok: false; errorCode: 'INSUFFICIENT_CREDITS' | 'IDEMPOTENCY_CONFLICT' };

export interface GenerationRepository {
  reserve(args: {
    userId: string;
    clientRequestId: string;
    fingerprint: string;
    input: NormalizedGenerationInput;
    prompt: BuiltPrompt;
    providerMode: 'mock' | 'live';
  }): Promise<ReserveResult>;
  claim(id: string): Promise<{ claimed: boolean; record: GenerationRecord }>;
  complete(
    id: string,
    result: { path: string; mime: string; width: number; height: number; providerJobId: string },
  ): Promise<GenerationRecord>;
  fail(id: string, errorCode: string): Promise<GenerationRecord>;
}

export interface ImageStorage {
  upload(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  signedUrl(path: string, download: boolean): Promise<string>;
}

export interface GenerationDeps {
  repo: GenerationRepository;
  storage: ImageStorage;
  providers: Record<'mock' | 'live', ImageProvider | null>;
  sleep(ms: number): Promise<void>;
}

export interface GenerateResponse {
  generationId: string;
  status: GenerationStatus;
  prompt: string;
  balance?: number;
  code?: string;
  errorCode?: string;
  result?: { url: string; width: number; height: number; mime: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidLocale(value: unknown): value is Locale {
  return value === 'zh' || value === 'en';
}

function recordPath(record: GenerationRecord): string {
  return `${record.userId}/${record.id}.svg`;
}

function baseResponse(record: GenerationRecord, status: number): { status: number; body: GenerateResponse } {
  return {
    status,
    body: {
      generationId: record.id,
      status: record.status,
      prompt: record.prompt,
      balance: record.balance,
      errorCode: record.errorCode,
    },
  };
}

export async function handleGenerateRequest(
  body: unknown,
  userId: string,
  deps: GenerationDeps,
): Promise<{ status: number; body: GenerateResponse }> {
  if (!isRecord(body) || !isRecord(body.input) || !isValidLocale(body.locale)) {
    return { status: 400, body: { generationId: '', status: 'failed', prompt: '', code: 'VALIDATION_ERROR' } };
  }

  const clientRequestId = body.clientRequestId;
  if (typeof clientRequestId !== 'string' || !UUID_RE.test(clientRequestId)) {
    return { status: 400, body: { generationId: '', status: 'failed', prompt: '', code: 'VALIDATION_ERROR' } };
  }

  const validated = validateGenerationInput(body.input);
  if (!validated.ok) {
    return { status: 400, body: { generationId: '', status: 'failed', prompt: '', code: 'VALIDATION_ERROR' } };
  }

  const input = validated.value;
  const prompt = buildPrompt(input, body.locale);
  const fingerprintSource = JSON.stringify([
    input.imageType,
    input.ratio,
    input.style,
    input.scene,
    input.whitespace,
    input.subject,
    input.supplement,
    body.locale,
    PROMPT_VERSION,
  ]);
  const fingerprint = await sha256Hex(fingerprintSource);

  const reserve = await deps.repo.reserve({
    userId,
    clientRequestId,
    fingerprint,
    input,
    prompt,
    providerMode: 'mock',
  });

  if (!reserve.ok) {
    if (reserve.errorCode === 'INSUFFICIENT_CREDITS') {
      return {
        status: 402,
        body: { generationId: '', status: 'failed', prompt: '', code: 'INSUFFICIENT_CREDITS' },
      };
    }
    return {
      status: 409,
      body: { generationId: '', status: 'failed', prompt: '', code: 'IDEMPOTENCY_CONFLICT' },
    };
  }

  const record = reserve.record;

  if (record.status === 'succeeded') {
    const url = await deps.storage.signedUrl(recordPath(record), false);
    return {
      status: 200,
      body: {
        generationId: record.id,
        status: record.status,
        prompt: record.prompt,
        balance: record.balance,
        result: {
          url,
          width: record.result?.width ?? 0,
          height: record.result?.height ?? 0,
          mime: record.result?.mime ?? 'image/svg+xml',
        },
      },
    };
  }

  if (record.status === 'failed') {
    return baseResponse(record, 200);
  }

  const claim = await deps.repo.claim(record.id);
  if (!claim.claimed) {
    return baseResponse(claim.record, 202);
  }

  const claimed = claim.record;
  const provider = deps.providers[claimed.providerMode];
  if (!provider) {
    return {
      status: 503,
      body: {
        generationId: claimed.id,
        status: claimed.status,
        prompt: claimed.prompt,
        balance: claimed.balance,
        code: 'PROVIDER_NOT_CONFIGURED',
      },
    };
  }

  const delays = [150, 400];
  let image;
  try {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        image = await provider.generate({
          generationId: claimed.id,
          ratio: claimed.ratio,
          imageType: claimed.imageType,
          prompt: claimed.prompt,
          idempotencyKey: claimed.id,
        });
        break;
      } catch (error) {
        const retryable = error instanceof Error
          && error.name === 'ProviderError'
          && (error as ProviderError).retryable;
        if (retryable && attempt < 3) {
          await deps.sleep(delays[attempt - 1]);
          continue;
        }
        throw error;
      }
    }

    if (!image) {
      throw new Error('PROVIDER_EMPTY_RESULT');
    }

    const path = recordPath(claimed);
    await deps.storage.upload(path, image.bytes, image.mimeType);
  } catch {
    const failed = await deps.repo.fail(claimed.id, 'PROVIDER_FAILED');
    return baseResponse(failed, 200);
  }

  const completed = await deps.repo.complete(claimed.id, {
    path: recordPath(claimed),
    mime: image.mimeType,
    width: image.width,
    height: image.height,
    providerJobId: image.providerJobId,
  });

  const url = await deps.storage.signedUrl(recordPath(completed), false);
  return {
    status: 201,
    body: {
      generationId: completed.id,
      status: completed.status,
      prompt: completed.prompt,
      balance: completed.balance,
      result: {
        url,
        width: completed.result?.width ?? image.width,
        height: completed.result?.height ?? image.height,
        mime: completed.result?.mime ?? image.mimeType,
      },
    },
  };
}
