import { supabase, supabaseConfig } from './supabase';
import type {
  CreditAccount,
  GenerateRequest,
  GenerateResponse,
  GenerationRow,
} from './types';
import { GENERATION_PUBLIC_COLUMNS } from './types';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number, message = code) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function requireSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    throw new ApiError('UNAUTHENTICATED', 401, 'Authentication required.');
  }
  return data.session;
}

async function invoke<T>(name: string, body: unknown): Promise<T> {
  const session = await requireSession();
  const baseUrl = supabaseConfig.url.replace(/\/+$/, '');
  let response: Response;

  try {
    response = await fetch(baseUrl + '/functions/v1/' + name, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        apikey: supabaseConfig.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0, 'Network request failed.');
  }

  if (!response.ok) {
    let code = 'REQUEST_FAILED';
    let message = code;
    try {
      const payload = (await response.json()) as { code?: unknown; message?: unknown };
      if (typeof payload.code === 'string' && payload.code.trim()) code = payload.code;
      if (typeof payload.message === 'string' && payload.message.trim()) message = payload.message;
    } catch {
      // Preserve the fallback when a proxy returns a non-JSON body.
    }
    throw new ApiError(code, response.status, message);
  }

  return (await response.json()) as T;
}

export const generateImage = (request: GenerateRequest) =>
  invoke<GenerateResponse>('generate-image', request);

export const signImageUrl = (generationId: string, download = false) =>
  invoke<{ url: string; expiresIn: number }>('sign-image-url', {
    generationId,
    download,
  });

function throwLoadFailure(cause: unknown): never {
  if (cause instanceof ApiError) throw cause;
  throw new ApiError('LOAD_FAILED', 0, 'Unable to load data.');
}

export async function getCreditBalance(): Promise<number> {
  try {
    const session = await requireSession();
    const { data, error } = await supabase
      .from('credit_accounts')
      .select('user_id, balance, updated_at')
      .eq('user_id', session.user.id)
      .maybeSingle<CreditAccount>();

    if (error || !data) throw new ApiError('LOAD_FAILED', 0, 'Unable to load balance.');
    return data.balance;
  } catch (error) {
    return throwLoadFailure(error);
  }
}

export async function getGeneration(id: string): Promise<GenerationRow> {
  try {
    const session = await requireSession();
    const { data, error } = await supabase
      .from('generations')
      .select(GENERATION_PUBLIC_COLUMNS)
      .eq('id', id)
      .eq('user_id', session.user.id)
      .maybeSingle<GenerationRow>();

    if (error) throw new ApiError('LOAD_FAILED', 0, 'Unable to load generation.');
    if (!data) throw new ApiError('NOT_FOUND', 404, 'Generation not found.');
    return data;
  } catch (error) {
    return throwLoadFailure(error);
  }
}

export async function listGenerations(): Promise<GenerationRow[]> {
  try {
    const session = await requireSession();
    const { data, error } = await supabase
      .from('generations')
      .select(GENERATION_PUBLIC_COLUMNS)
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .returns<GenerationRow[]>();

    if (error) throw new ApiError('LOAD_FAILED', 0, 'Unable to load history.');
    return data ?? [];
  } catch (error) {
    return throwLoadFailure(error);
  }
}
