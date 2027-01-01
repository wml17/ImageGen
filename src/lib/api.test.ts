import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GENERATION_PUBLIC_COLUMNS, type GenerateRequest, type GenerationRow } from './types';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  from: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: mocks.getSession },
    from: mocks.from,
  },
  supabaseConfig: {
    url: 'https://demo.supabase.co',
    anonKey: 'anon-key',
  },
}));

import {
  ApiError,
  generateImage,
  getCreditBalance,
  getGeneration,
  listGenerations,
  signImageUrl,
} from './api';

const request: GenerateRequest = {
  clientRequestId: '10000000-0000-0000-0000-000000000001',
  locale: 'zh',
  input: {
    imageType: 'marketing_poster',
    ratio: '1:1',
    style: 'auto',
    scene: 'auto',
    whitespace: 'none',
    subject: '一只橘猫',
    supplement: '',
  },
};

const session = {
  access_token: 'access-token',
  user: { id: 'user-1' },
};

beforeEach(() => {
  mocks.getSession.mockReset();
  mocks.from.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('typed API client', () => {
  it('无会话时抛出 UNAUTHENTICATED', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(generateImage(request)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'UNAUTHENTICATED',
      status: 401,
    });
  });

  it('把 402 响应转换为 INSUFFICIENT_CREDITS', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ code: 'INSUFFICIENT_CREDITS', message: 'No credits left' }),
          { status: 402, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(generateImage(request)).rejects.toEqual(
      expect.objectContaining<Partial<ApiError>>({
        code: 'INSUFFICIENT_CREDITS',
        status: 402,
      }),
    );
  });

  it('成功响应原样返回并携带认证头', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    const response = {
      generationId: 'gen-1',
      status: 'succeeded',
      prompt: '专业提示词',
      balance: 4,
      result: { url: 'https://signed.example/image', width: 1024, height: 1024, mime: 'image/svg+xml' },
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(response), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateImage(request)).resolves.toEqual(response);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://demo.supabase.co/functions/v1/generate-image',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer access-token',
          apikey: 'anon-key',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      }),
    );
  });

  it('网络异常转换为 NETWORK_ERROR', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(signImageUrl('gen-1', true)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });

  it('读取当前用户余额时使用 RLS 会话', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { user_id: 'user-1', balance: 5, updated_at: '2027-01-01T00:00:00Z' },
      error: null,
    });
    const firstEq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq: firstEq });
    mocks.from.mockReturnValue({ select });

    await expect(getCreditBalance()).resolves.toBe(5);
    expect(mocks.from).toHaveBeenCalledWith('credit_accounts');
    expect(firstEq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('getGeneration selects only public generation columns for the current user', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    const publicRow = { id: 'gen-1', status: 'succeeded', subject: '橘猫' } as GenerationRow;
    const maybeSingle = vi.fn().mockResolvedValue({ data: publicRow, error: null });
    const secondEq = vi.fn().mockReturnValue({ maybeSingle });
    const firstEq = vi.fn().mockReturnValue({ eq: secondEq });
    const select = vi.fn().mockReturnValue({ eq: firstEq });
    mocks.from.mockReturnValue({ select });

    await expect(getGeneration('gen-1')).resolves.toBe(publicRow);

    expect(mocks.from).toHaveBeenCalledWith('generations');
    expect(select).toHaveBeenCalledWith(GENERATION_PUBLIC_COLUMNS);
    expect(firstEq).toHaveBeenCalledWith('id', 'gen-1');
    expect(secondEq).toHaveBeenCalledWith('user_id', 'user-1');
    for (const internal of [
      'request_fingerprint',
      'client_request_id',
      'attempt_count',
      'lease_expires_at',
      'provider_job_id',
      'result_path',
      'reserved_credits',
      'provider_mode',
    ]) {
      expect(GENERATION_PUBLIC_COLUMNS).not.toContain(internal);
    }
  });

  it('listGenerations selects only public columns and keeps newest-first ordering', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    const publicRows = [{ id: 'gen-1', status: 'failed', subject: '橘猫' } as GenerationRow];
    const returns = vi.fn().mockResolvedValue({ data: publicRows, error: null });
    const order = vi.fn().mockReturnValue({ returns });
    const firstEq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq: firstEq });
    mocks.from.mockReturnValue({ select });

    await expect(listGenerations()).resolves.toBe(publicRows);

    expect(select).toHaveBeenCalledWith(GENERATION_PUBLIC_COLUMNS);
    expect(firstEq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
  });
});
