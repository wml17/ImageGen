import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, useI18n } from '../i18n/I18nProvider';

const mocks = vi.hoisted(() => ({
  authState: { user: null as { id: string } | null, loading: false },
  creditsState: {
    balance: null as number | null,
    loading: false,
    upgradeReason: null as 'manual' | 'insufficient' | null,
    refresh: vi.fn<() => Promise<void>>(),
    syncBalance: vi.fn<(value: number) => void>(),
    openUpgrade: vi.fn<(reason?: 'manual' | 'insufficient') => void>(),
    closeUpgrade: vi.fn<() => void>(),
  },
  navigate: vi.fn<(to: string, options?: unknown) => void>(),
  generateImage: vi.fn(),
  getGeneration: vi.fn(),
  signImageUrl: vi.fn(),
  saveDraft: vi.fn(),
  loadDraft: vi.fn(),
  claimGuestDraft: vi.fn(),
  clearDraft: vi.fn(),
}));

vi.mock('../lib/api', () => {
  class ApiError extends Error {
    readonly code: string;
    readonly status: number;

    constructor(code: string, status: number, message = code) {
      super(message);
      this.name = 'ApiError';
      this.code = code;
      this.status = status;
    }
  }

  return {
    ApiError,
    generateImage: mocks.generateImage,
    getGeneration: mocks.getGeneration,
    signImageUrl: mocks.signImageUrl,
  };
});

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => mocks.authState,
}));

vi.mock('../credits/CreditsProvider', () => ({
  useCredits: () => mocks.creditsState,
}));

vi.mock('../studio/draft', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../studio/draft')>();
  return {
    ...actual,
    saveDraft: mocks.saveDraft,
    loadDraft: mocks.loadDraft,
    claimGuestDraft: mocks.claimGuestDraft,
    clearDraft: mocks.clearDraft,
  };
});

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => mocks.navigate };
});

import { StudioPage } from './StudioPage';

function LocaleToggle() {
  const { locale, setLocale } = useI18n();
  return (
    <button type="button" onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}>
      toggle locale
    </button>
  );
}

function studioTree(options?: { user?: { id: string } | null; balance?: number | null }) {
  mocks.authState.user = options?.user ?? null;
  mocks.creditsState.balance = options?.balance ?? null;
  mocks.creditsState.upgradeReason = null;

  return (
    <I18nProvider>
      <MemoryRouter initialEntries={['/studio']}>
        <LocaleToggle />
        <StudioPage />
      </MemoryRouter>
    </I18nProvider>
  );
}

function renderStudio(options?: { user?: { id: string } | null; balance?: number | null }) {
  return render(studioTree(options));
}

function generateButton() {
  return screen.getAllByRole('button', { name: /生成画面/ })[0];
}

describe('StudioPage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.authState = { user: null, loading: false };
    mocks.creditsState = {
      balance: null,
      loading: false,
      upgradeReason: null,
      refresh: mocks.creditsState.refresh,
      syncBalance: mocks.creditsState.syncBalance,
      openUpgrade: mocks.creditsState.openUpgrade,
      closeUpgrade: mocks.creditsState.closeUpgrade,
    };
    mocks.navigate.mockReset();
    mocks.generateImage.mockReset();
    mocks.getGeneration.mockReset();
    mocks.signImageUrl.mockReset();
    mocks.saveDraft.mockReset();
    mocks.loadDraft.mockReset();
    mocks.claimGuestDraft.mockReset();
    mocks.clearDraft.mockReset();
    mocks.loadDraft.mockReturnValue(null);
    mocks.claimGuestDraft.mockReturnValue(null);
  });

  it('访客填写主体后点击生成会保存草稿并带返回地址去登录', async () => {
    const user = userEvent.setup();
    renderStudio({ user: null });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(screen.getByRole('radio', { name: '电影感' }));
    await user.click(generateButton());

    expect(mocks.saveDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ subject: '雨中的橘猫', style: 'cinematic' }),
    );
    expect(mocks.navigate).toHaveBeenCalledWith('/login', { state: { from: '/studio' } });
    expect(mocks.generateImage).not.toHaveBeenCalled();
  });

  it('登录用户成功后显示图片并同步服务端余额', async () => {
    const user = userEvent.setup();
    mocks.generateImage.mockResolvedValue({
      generationId: 'g1',
      status: 'succeeded',
      balance: 4,
      prompt: '实际提示词',
      result: {
        url: 'https://signed/image',
        mime: 'image/svg+xml',
        width: 1024,
        height: 1024,
      },
    });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());

    expect(await screen.findByRole('img', { name: /雨中的橘猫/ })).toHaveAttribute(
      'src',
      'https://signed/image',
    );
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledWith(4);
  });

  it('成功后修改选项会清除旧结果并恢复新选项的实时提示词', async () => {
    const user = userEvent.setup();
    mocks.generateImage.mockResolvedValue({
      generationId: 'g1',
      status: 'succeeded',
      balance: 4,
      prompt: '旧的实际提示词',
      result: {
        url: 'https://signed/old-result',
        mime: 'image/svg+xml',
        width: 1024,
        height: 1024,
      },
    });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());
    const oldResult = await screen.findByRole('img', { name: /雨中的橘猫/ });
    expect(oldResult).toHaveAttribute('src', 'https://signed/old-result');

    await user.click(screen.getByRole('radio', { name: '水彩插画' }));

    expect(screen.queryByRole('img', { name: /雨中的橘猫/ })).not.toHaveAttribute(
      'src',
      'https://signed/old-result',
    );
    expect(screen.getByRole('heading', { name: '你的专业提示词 · 实时生成' })).toBeInTheDocument();
    const prompt = screen.getByTestId('prompt-preview');
    expect(prompt).toHaveTextContent('水彩插画');
    expect(prompt).not.toHaveTextContent('旧的实际提示词');
    expect(within(screen.getByTestId('stage-meta')).getByText('水彩插画')).toBeInTheDocument();
  });

  it('提交处理中锁定全部创作单控件，避免输入与在途任务错配', async () => {
    let resolveGeneration: ((value: unknown) => void) | undefined;
    mocks.generateImage.mockReturnValue(
      new Promise((resolve) => {
        resolveGeneration = resolve;
      }),
    );
    const user = userEvent.setup();
    renderStudio({ user: { id: 'u1' }, balance: 5 });
    const subject = screen.getByLabelText('画面主体');
    const supplement = screen.getByLabelText('补充要求');

    await user.type(subject, '雨中的橘猫');
    await user.click(generateButton());

    expect(subject).toBeDisabled();
    expect(supplement).toBeDisabled();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();

    await act(async () => {
      resolveGeneration?.({
        generationId: 'g1',
        status: 'failed',
        balance: 5,
        prompt: 'p',
      });
      await Promise.resolve();
    });
  });

  it('空主体显示错误且不调用生成接口', async () => {
    const user = userEvent.setup();
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.click(generateButton());

    expect(screen.getByText('请描述画面主体。')).toBeInTheDocument();
    expect(mocks.generateImage).not.toHaveBeenCalled();
  });

  it('客户端余额为 0 时打开升级面板且不调用生成接口', async () => {
    const user = userEvent.setup();
    renderStudio({ user: { id: 'u1' }, balance: 0 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());

    expect(mocks.creditsState.openUpgrade).toHaveBeenCalledWith('insufficient');
    expect(mocks.generateImage).not.toHaveBeenCalled();
  });

  it('服务端 402 同样打开升级面板', async () => {
    const user = userEvent.setup();
    const { ApiError } = await import('../lib/api');
    mocks.generateImage.mockRejectedValue(new ApiError('INSUFFICIENT_CREDITS', 402));
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());

    expect(mocks.creditsState.openUpgrade).toHaveBeenCalledWith('insufficient');
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledWith(0);
  });

  it('网络结果不确定时保留同一请求编号重试，成功后只创建一次任务', async () => {
    const user = userEvent.setup();
    const { ApiError } = await import('../lib/api');
    mocks.generateImage
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 0))
      .mockResolvedValueOnce({
        generationId: 'g1',
        status: 'succeeded',
        balance: 4,
        prompt: '实际提示词',
        result: { url: 'https://signed/retried', mime: 'image/svg+xml', width: 1024, height: 1024 },
      });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());
    const retry = (await screen.findAllByRole('button', { name: /重试生成/ }))[0];
    expect(screen.getByLabelText('画面主体')).toBeDisabled();
    expect(screen.getAllByRole('radio')[0]).toBeDisabled();
    await user.click(retry);

    expect(await screen.findByRole('img', { name: /雨中的橘猫/ })).toHaveAttribute(
      'src',
      'https://signed/retried',
    );
    expect(mocks.generateImage).toHaveBeenCalledTimes(2);
    expect(mocks.generateImage.mock.calls[0][0].clientRequestId).toBe(
      mocks.generateImage.mock.calls[1][0].clientRequestId,
    );
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledTimes(1);
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledWith(4);
  });

  it('服务端 5xx 后重试沿用同一请求编号而不是新建扣分任务', async () => {
    const user = userEvent.setup();
    const { ApiError } = await import('../lib/api');
    mocks.generateImage
      .mockRejectedValueOnce(new ApiError('REQUEST_FAILED', 503))
      .mockResolvedValueOnce({ generationId: 'g2', status: 'pending', balance: 4, prompt: 'p' });
    mocks.getGeneration.mockResolvedValue({
      id: 'g2',
      user_id: 'u1',
      status: 'failed',
      error_code: 'PROVIDER_FAILED',
      prompt: 'p',
    });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());
    const retry = (await screen.findAllByRole('button', { name: /重试生成/ }))[0];
    await user.click(retry);

    expect(await screen.findByText('生成失败，1 积分已退回。')).toBeInTheDocument();
    expect(mocks.generateImage).toHaveBeenCalledTimes(2);
    expect(mocks.generateImage.mock.calls[0][0].clientRequestId).toBe(
      mocks.generateImage.mock.calls[1][0].clientRequestId,
    );
  });

  it('失败响应显示退款文案并刷新余额', async () => {
    const user = userEvent.setup();
    mocks.generateImage.mockResolvedValue({
      generationId: 'g1',
      status: 'failed',
      balance: 5,
      prompt: '实际提示词',
    });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());

    expect(await screen.findByText('生成失败，1 积分已退回。')).toBeInTheDocument();
    expect(mocks.creditsState.refresh).toHaveBeenCalled();
  });

  it('pending 任务轮询后成功并只签名一次', async () => {
    const user = userEvent.setup();
    mocks.generateImage.mockResolvedValue({
      generationId: 'g1',
      status: 'pending',
      prompt: 'server prompt',
    });
    mocks.getGeneration.mockResolvedValue({
      id: 'g1',
      user_id: 'u1',
      status: 'succeeded',
      result_width: 1024,
      result_height: 1024,
      result_mime: 'image/svg+xml',
      prompt: 'server prompt',
    });
    mocks.signImageUrl.mockResolvedValue({ url: 'https://signed/polled', expiresIn: 600 });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(generateButton());

    expect(await screen.findByRole('img', { name: /雨中的橘猫/ })).toHaveAttribute(
      'src',
      'https://signed/polled',
    );
    expect(mocks.getGeneration).toHaveBeenCalledTimes(1);
    expect(mocks.signImageUrl).toHaveBeenCalledTimes(1);
  });

  it('实时提示词随风格与主体更新，并随语言切换为英文', async () => {
    const user = userEvent.setup();
    renderStudio({ user: null });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(screen.getByRole('radio', { name: '电影感' }));
    const prompt = screen.getByTestId('prompt-preview');
    expect(prompt).toHaveTextContent('雨中的橘猫');
    expect(prompt).toHaveTextContent('电影感');

    await user.click(screen.getByRole('button', { name: 'toggle locale' }));
    expect(prompt).toHaveTextContent('The main subject is "雨中的橘猫"');
    expect(prompt).toHaveTextContent('cinematic styling');
  });

  it('主体与补充要求计数器显示码点长度', async () => {
    renderStudio({ user: null });
    const subject = screen.getByLabelText('画面主体');
    fireEvent.change(subject, { target: { value: '猫'.repeat(300) } });
    const supplement = screen.getByLabelText('补充要求');
    fireEvent.change(supplement, { target: { value: '光'.repeat(500) } });

    expect(screen.getByText('300 / 300')).toBeInTheDocument();
    expect(screen.getByText('500 / 500')).toBeInTheDocument();
  });

  it('按 Unicode 码点截断 emoji，而不按 UTF-16 代码单元提前截断', () => {
    renderStudio({ user: null });
    const subject = screen.getByLabelText('画面主体');
    const supplement = screen.getByLabelText('补充要求');

    fireEvent.change(subject, { target: { value: '😀'.repeat(310) } });
    fireEvent.change(supplement, { target: { value: '🌊'.repeat(510) } });

    expect(subject).toHaveValue('😀'.repeat(300));
    expect(supplement).toHaveValue('🌊'.repeat(500));
    expect(screen.getByText('300 / 300')).toBeInTheDocument();
    expect(screen.getByText('500 / 500')).toBeInTheDocument();
  });

  it('轮询暂时读取失败时继续查询同一任务，恢复成功后不新建任务也不误退款', async () => {
    vi.useFakeTimers();
    const { ApiError } = await import('../lib/api');
    mocks.generateImage.mockResolvedValue({
      generationId: 'g1',
      status: 'pending',
      balance: 4,
      prompt: 'server prompt',
    });
    mocks.getGeneration
      .mockRejectedValueOnce(new ApiError('LOAD_FAILED', 0))
      .mockResolvedValueOnce({
        id: 'g1',
        user_id: 'u1',
        status: 'succeeded',
        result_width: 1024,
        result_height: 1024,
        result_mime: 'image/svg+xml',
        prompt: 'server prompt',
      });
    mocks.signImageUrl.mockResolvedValue({ url: 'https://signed/recovered', expiresIn: 600 });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    fireEvent.change(screen.getByLabelText('画面主体'), { target: { value: '雨中的橘猫' } });
    fireEvent.click(generateButton());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.generateImage).toHaveBeenCalledTimes(1);
    expect(mocks.getGeneration).toHaveBeenCalledTimes(1);
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('生成失败，1 积分已退回。')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /正在生成/ })[0]).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.generateImage).toHaveBeenCalledTimes(1);
    expect(mocks.getGeneration).toHaveBeenCalledTimes(2);
    expect(mocks.getGeneration).toHaveBeenCalledWith('g1');
    expect(mocks.signImageUrl).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('img', { name: /雨中的橘猫/ })).toHaveAttribute(
      'src',
      'https://signed/recovered',
    );
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledTimes(1);
    expect(mocks.creditsState.refresh).not.toHaveBeenCalled();
  });

  it('pending 轮询按 2 秒继续，并在卸载后取消计时器', async () => {
    vi.useFakeTimers();
    mocks.generateImage.mockResolvedValue({ generationId: 'g1', status: 'pending', prompt: 'p' });
    mocks.getGeneration.mockResolvedValue({
      id: 'g1',
      user_id: 'u1',
      status: 'processing',
      prompt: 'p',
    });
    const view = renderStudio({ user: { id: 'u1' }, balance: 5 });

    fireEvent.change(screen.getByLabelText('画面主体'), { target: { value: '雨中的橘猫' } });
    fireEvent.click(generateButton());

    await act(async () => {
      await Promise.resolve();
    });
    expect(mocks.getGeneration).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
    });
    expect(mocks.getGeneration).toHaveBeenCalledTimes(2);

    view.unmount();
    await act(async () => {
      vi.advanceTimersByTime(6000);
      await Promise.resolve();
    });
    expect(mocks.getGeneration).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('切换登录账号时不会把上一账号的草稿带给新账号', async () => {
    vi.useFakeTimers();
    const draftForA = {
      imageType: 'marketing_poster' as const,
      ratio: '1:1' as const,
      style: 'auto' as const,
      scene: 'auto' as const,
      whitespace: 'none' as const,
      subject: '账号 A 的私有草稿',
      supplement: '',
    };
    mocks.loadDraft.mockImplementation((id?: string) => (id === 'u1' ? draftForA : null));
    mocks.claimGuestDraft.mockReturnValue(null);

    const view = render(studioTree({ user: { id: 'u1' }, balance: 5 }));
    expect(screen.getByLabelText('画面主体')).toHaveValue('账号 A 的私有草稿');

    mocks.saveDraft.mockClear();
    view.rerender(studioTree({ user: { id: 'u2' }, balance: 5 }));
    expect(screen.getByLabelText('画面主体')).toHaveValue('');

    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(mocks.saveDraft).toHaveBeenLastCalledWith(expect.objectContaining({ subject: '' }), 'u2');
    expect(mocks.saveDraft).not.toHaveBeenCalledWith(
      expect.objectContaining({ subject: '账号 A 的私有草稿' }),
      'u2',
    );
  });

  it('英文界面下结果摘要使用英文选项名', async () => {
    const user = userEvent.setup();
    mocks.generateImage.mockResolvedValue({
      generationId: 'g1',
      status: 'succeeded',
      balance: 4,
      prompt: 'server prompt',
      result: { url: 'https://signed/english', mime: 'image/svg+xml', width: 1024, height: 1024 },
    });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), 'orange cat');
    await user.click(screen.getByRole('button', { name: 'toggle locale' }));
    await user.click(screen.getAllByRole('button', { name: /Generate image/ })[0]);

    await screen.findByRole('img', { name: /orange cat/ });
    const meta = screen.getByTestId('stage-meta');
    expect(within(meta).getByText('Minimal graphic')).toBeInTheDocument();
    expect(within(meta).getByText('No reserved whitespace')).toBeInTheDocument();
    expect(within(meta).queryByText('极简平面')).not.toBeInTheDocument();
  });

  it('提示词卡片有完整标题，并可收起和展开', async () => {
    const user = userEvent.setup();
    renderStudio({ user: null });

    expect(screen.getByRole('heading', { name: '你的专业提示词 · 实时生成' })).toBeInTheDocument();
    expect(document.getElementById('prompt-preview-text')).not.toBeNull();

    const toggle = screen.getByRole('button', { name: '收起提示词' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('展开提示词');
    expect(document.getElementById('prompt-preview-text')).toBeNull();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('prompt-preview-text')).not.toBeNull();
  });

  it('剪贴板拒绝访问时提示用户按 Ctrl+C', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    try {
      renderStudio({ user: null });
      await user.click(screen.getByRole('button', { name: '复制提示词' }));
      expect(await screen.findByRole('status')).toHaveTextContent('Ctrl+C');
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
      else delete (navigator as unknown as { clipboard?: Clipboard }).clipboard;
    }
  });

  it('轮询收到失败终态后显示退款、刷新余额并停止', async () => {
    vi.useFakeTimers();
    mocks.generateImage.mockResolvedValue({ generationId: 'g1', status: 'pending', prompt: 'p' });
    mocks.getGeneration.mockResolvedValue({
      id: 'g1',
      user_id: 'u1',
      status: 'failed',
      error_code: 'PROVIDER_FAILED',
      prompt: 'p',
    });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    fireEvent.change(screen.getByLabelText('画面主体'), { target: { value: '雨中的橘猫' } });
    fireEvent.click(generateButton());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('生成失败，1 积分已退回。')).toBeInTheDocument();
    expect(mocks.creditsState.refresh).toHaveBeenCalled();
    expect(mocks.getGeneration).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(6000);
      await Promise.resolve();
    });
    expect(mocks.getGeneration).toHaveBeenCalledTimes(1);
  });

  it('签名地址暂时失败时不误报生成失败，并在 2 秒后重试', async () => {
    vi.useFakeTimers();
    const { ApiError } = await import('../lib/api');
    mocks.generateImage.mockResolvedValue({ generationId: 'g1', status: 'pending', prompt: 'server prompt' });
    mocks.getGeneration.mockResolvedValue({
      id: 'g1',
      user_id: 'u1',
      status: 'succeeded',
      result_width: 1024,
      result_height: 1024,
      result_mime: 'image/svg+xml',
      prompt: 'server prompt',
    });
    mocks.signImageUrl
      .mockRejectedValueOnce(new ApiError('REQUEST_FAILED', 500))
      .mockResolvedValueOnce({ url: 'https://signed/retried', expiresIn: 600 });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    fireEvent.change(screen.getByLabelText('画面主体'), { target: { value: '雨中的橘猫' } });
    fireEvent.click(generateButton());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.signImageUrl).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('生成失败，1 积分已退回。')).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2000);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.signImageUrl).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('img', { name: /雨中的橘猫/ })).toHaveAttribute('src', 'https://signed/retried');
  });

  it('不确定结果后切换界面语言，重试仍原样重放提交时的语言和输入指纹', async () => {
    const user = userEvent.setup();
    const { ApiError } = await import('../lib/api');
    mocks.generateImage
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 0))
      .mockResolvedValueOnce({
        generationId: 'g-locale-retry',
        status: 'succeeded',
        balance: 4,
        prompt: '原始中文提示词',
        result: {
          url: 'https://signed/locale-retry',
          mime: 'image/svg+xml',
          width: 1024,
          height: 1024,
        },
      });
    renderStudio({ user: { id: 'u1' }, balance: 5 });

    await user.type(screen.getByLabelText('画面主体'), '雨中的橘猫');
    await user.click(screen.getByRole('radio', { name: '电影感' }));
    await user.click(generateButton());
    expect((await screen.findAllByRole('button', { name: /重试生成/ })).length).toBeGreaterThan(0);

    // The global language control remains available while an outstanding
    // idempotency key locks the form. Retry must not send an English payload
    // under the request id originally reserved with a Chinese fingerprint.
    await user.click(screen.getByRole('button', { name: 'toggle locale' }));
    const retry = (await screen.findAllByRole('button', { name: /Try generating again/ }))[0];
    await user.click(retry);

    expect(await screen.findByRole('img', { name: /雨中的橘猫/ })).toHaveAttribute(
      'src',
      'https://signed/locale-retry',
    );
    expect(mocks.generateImage).toHaveBeenCalledTimes(2);
    expect(mocks.generateImage.mock.calls[1][0]).toEqual(mocks.generateImage.mock.calls[0][0]);
    expect(mocks.generateImage.mock.calls[0][0]).toMatchObject({
      locale: 'zh',
      input: { subject: '雨中的橘猫', style: 'cinematic' },
    });
    expect(mocks.generateImage.mock.calls[1][0].clientRequestId).toBe(
      mocks.generateImage.mock.calls[0][0].clientRequestId,
    );
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledTimes(1);
    expect(mocks.creditsState.syncBalance).toHaveBeenCalledWith(4);
  });
});
