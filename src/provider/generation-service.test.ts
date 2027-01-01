// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { DEFAULT_INPUT } from '../../supabase/functions/_shared/prompt-core/index.ts';
import { handleGenerateRequest } from '../../supabase/functions/_shared/generation-service.ts';
import { ProviderError } from '../../supabase/functions/_shared/provider.ts';

const request = {
  clientRequestId: '10000000-0000-0000-0000-000000000001',
  locale: 'zh' as const,
  input: { ...DEFAULT_INPUT, subject: '橘猫' },
};

interface TestDeps {
  repo: { reserve: Mock; claim: Mock; complete: Mock; fail: Mock };
  storage: { upload: Mock; signedUrl: Mock };
  providers: { mock: { mode: 'mock'; generate: Mock }; live: null };
  sleep: Mock;
}

function deps(overrides: Record<string, unknown> = {}): TestDeps {
  const record = {
    id: 'g1',
    userId: 'u1',
    status: 'pending',
    imageType: 'marketing_poster',
    ratio: '1:1',
    style: 'auto',
    scene: 'auto',
    whitespace: 'none',
    subject: '橘猫',
    supplement: '',
    promptLocale: 'zh',
    prompt: 'p',
    promptVersion: 'v',
    providerMode: 'mock',
    balance: 4,
  } as const;

  return {
    repo: {
      reserve: vi.fn().mockResolvedValue({ ok: true, record, replayed: false }),
      claim: vi.fn().mockResolvedValue({ claimed: true, record: { ...record, status: 'processing' } }),
      complete: vi.fn().mockImplementation(async (_id: string, result: object) => ({
        ...record,
        status: 'succeeded',
        result: { width: 1024, height: 1024, mime: 'image/svg+xml' },
        ...result,
      })),
      fail: vi.fn().mockResolvedValue({ ...record, status: 'failed', balance: 5 }),
    },
    storage: {
      upload: vi.fn().mockResolvedValue(undefined),
      signedUrl: vi.fn().mockResolvedValue('https://signed.example/image'),
    },
    providers: {
      mock: {
        mode: 'mock',
        generate: vi.fn().mockResolvedValue({
          bytes: new Uint8Array([1]),
          mimeType: 'image/svg+xml',
          width: 1024,
          height: 1024,
          providerJobId: 'mock:g1',
        }),
      },
      live: null,
    },
    sleep: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as TestDeps;
}

describe('handleGenerateRequest', () => {
  it('成功时预留、领取、上传、登记并返回签名地址与新余额', async () => {
    const d = deps();
    const result = await handleGenerateRequest(request, 'u1', d);
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      status: 'succeeded',
      balance: 4,
      result: {
        url: 'https://signed.example/image',
        width: 1024,
        height: 1024,
      },
    });
    expect(d.repo.reserve).toHaveBeenCalledOnce();
    expect(d.storage.upload).toHaveBeenCalledWith(
      'u1/g1.svg',
      expect.any(Uint8Array),
      'image/svg+xml',
    );
  });

  it('余额不足直接返回 402，不调用提供商', async () => {
    const d = deps();
    d.repo.reserve.mockResolvedValue({ ok: false, errorCode: 'INSUFFICIENT_CREDITS' });
    const result = await handleGenerateRequest(request, 'u1', d);
    expect(result.status).toBe(402);
    expect(result.body).toMatchObject({ code: 'INSUFFICIENT_CREDITS' });
    expect(d.providers.mock.generate).not.toHaveBeenCalled();
  });

  it('提供商最终失败会调用一次退款并返回失败记录', async () => {
    const d = deps();
    d.providers.mock.generate.mockRejectedValue(new Error('boom'));
    const result = await handleGenerateRequest(
      { ...request, locale: 'en', input: { ...DEFAULT_INPUT, subject: 'orange cat' } },
      'u1',
      d,
    );
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ status: 'failed', balance: 5 });
    expect(d.repo.fail).toHaveBeenCalledWith('g1', 'PROVIDER_FAILED');
  });

  it('输入错误不调用仓库', async () => {
    const d = deps();
    const result = await handleGenerateRequest({ ...request, input: { ...DEFAULT_INPUT, subject: '   ' } }, 'u1', d);
    expect(result.status).toBe(400);
    expect(d.repo.reserve).not.toHaveBeenCalled();
  });

  it('不同载荷重放返回 409', async () => {
    const d = deps();
    d.repo.reserve.mockResolvedValue({ ok: false, errorCode: 'IDEMPOTENCY_CONFLICT' });
    const result = await handleGenerateRequest(request, 'u1', d);
    expect(result.status).toBe(409);
    expect(d.providers.mock.generate).not.toHaveBeenCalled();
  });

  it('相同载荷重放返回已成功记录且不再调用提供商', async () => {
    const d = deps();
    d.repo.reserve.mockResolvedValue({
      ok: true,
      replayed: true,
      record: {
        id: 'g1',
        userId: 'u1',
        status: 'succeeded',
        imageType: 'marketing_poster',
        ratio: '1:1',
        style: 'auto',
        scene: 'auto',
        whitespace: 'none',
        subject: '橘猫',
        supplement: '',
        promptLocale: 'zh',
        prompt: 'p',
        promptVersion: 'v',
        providerMode: 'mock',
        balance: 4,
        result: { width: 1024, height: 1024, mime: 'image/svg+xml' },
      },
    });
    const result = await handleGenerateRequest(request, 'u1', d);
    expect(result.status).toBe(200);
    expect(result.body.status).toBe('succeeded');
    expect(d.providers.mock.generate).not.toHaveBeenCalled();
  });

  it('上传失败会退款', async () => {
    const d = deps();
    d.storage.upload.mockRejectedValue(new Error('upload failed'));
    const result = await handleGenerateRequest(request, 'u1', d);
    expect(result.status).toBe(200);
    expect(result.body.status).toBe('failed');
    expect(d.repo.fail).toHaveBeenCalledWith('g1', 'PROVIDER_FAILED');
  });

  it('没有领取到任务时返回 202，不调用提供商', async () => {
    const d = deps();
    d.repo.claim.mockResolvedValue({
      claimed: false,
      record: {
        id: 'g1',
        userId: 'u1',
        status: 'processing',
        imageType: 'marketing_poster',
        ratio: '1:1',
        style: 'auto',
        scene: 'auto',
        whitespace: 'none',
        subject: '橘猫',
        supplement: '',
        promptLocale: 'zh',
        prompt: 'p',
        promptVersion: 'v',
        providerMode: 'mock',
        balance: 4,
      },
    });
    const result = await handleGenerateRequest(request, 'u1', d);
    expect(result.status).toBe(202);
    expect(d.providers.mock.generate).not.toHaveBeenCalled();
  });

  it('可重试错误会在 150ms 后重试并成功', async () => {
    const d = deps();
    d.providers.mock.generate
      .mockRejectedValueOnce(new ProviderError('TIMEOUT', true))
      .mockResolvedValueOnce({
        bytes: new Uint8Array([1]),
        mimeType: 'image/svg+xml',
        width: 1024,
        height: 1024,
        providerJobId: 'mock:g1',
      });

    const result = await handleGenerateRequest(request, 'u1', d);

    expect(result.status).toBe(201);
    expect(d.providers.mock.generate).toHaveBeenCalledTimes(2);
    expect(d.sleep).toHaveBeenCalledWith(150);
  });

  it('不可重试错误立即失败且不等待', async () => {
    const d = deps();
    d.providers.mock.generate.mockRejectedValue(
      new ProviderError('REJECTED', false),
    );

    const result = await handleGenerateRequest(request, 'u1', d);

    expect(result.status).toBe(200);
    expect(result.body.status).toBe('failed');
    expect(d.providers.mock.generate).toHaveBeenCalledTimes(1);
    expect(d.sleep).not.toHaveBeenCalled();
  });
});
