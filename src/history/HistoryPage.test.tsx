import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider';
import type { GenerationRow } from '../lib/types';
import { HistoryPage } from './HistoryPage';
import { toHistoryItem } from './types';

const api = vi.hoisted(() => ({
  listGenerations: vi.fn(),
  getGeneration: vi.fn(),
  signImageUrl: vi.fn(),
}));
const refreshCredits = vi.hoisted(() => vi.fn());

vi.mock('../lib/api', () => api);
vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false }),
}));
vi.mock('../credits/CreditsProvider', () => ({
  useCredits: () => ({ refresh: refreshCredits }),
}));

function row(overrides: Partial<GenerationRow> & Pick<GenerationRow, 'id' | 'status'>): GenerationRow {
  const now = '2027-01-01T10:00:00.000Z';
  return {
    user_id: 'user-1',
    client_request_id: `request-${overrides.id}`,
    request_fingerprint: `fingerprint-${overrides.id}`,
    image_type: 'marketing_poster',
    ratio: '1:1',
    style: 'cinematic',
    scene: 'auto',
    whitespace: 'top_title',
    subject: '雨夜霓虹下的红色雨伞',
    supplement: '不要人物',
    prompt_locale: 'zh',
    prompt: '请创作一张用于营销海报的图片。完整提示词。',
    prompt_version: '2027-01-01.1',
    reserved_credits: 1,
    provider_mode: 'mock',
    provider_job_id: null,
    attempt_count: 0,
    lease_expires_at: null,
    error_code: null,
    result_path: null,
    result_mime: null,
    result_width: null,
    result_height: null,
    created_at: now,
    started_at: null,
    finished_at: null,
    ...overrides,
  };
}

const rows: GenerationRow[] = [
  row({ id: 'pending-1', status: 'pending', subject: '排队中的山峰', created_at: '2027-01-05T10:00:00.000Z' }),
  row({ id: 'processing-1', status: 'processing', subject: '绘制中的森林', created_at: '2027-01-04T10:00:00.000Z' }),
  row({
    id: 'success-1', status: 'succeeded', subject: '雨夜霓虹下的红色雨伞', ratio: '16:9', style: 'cinematic',
    prompt: '这是一条需要完整显示并且可以自动换行的最终提示词。', prompt_version: '2027-01-01.9',
    result_path: 'user-1/success-1.svg', result_mime: 'image/svg+xml', result_width: 1280, result_height: 720,
    created_at: '2027-01-03T10:00:00.000Z',
  }),
  row({ id: 'failed-1', status: 'failed', subject: '未完成的沙漠', error_code: 'PROVIDER_FAILED', created_at: '2027-01-02T10:00:00.000Z' }),
  row({
    id: 'success-2', status: 'succeeded', subject: '竖幅水彩花朵', ratio: '9:16', style: 'watercolor',
    result_path: 'user-1/success-2.svg', result_mime: 'image/svg+xml', result_width: 720, result_height: 1280,
    created_at: '2027-01-01T10:00:00.000Z',
  }),
];

function renderPage() {
  return render(
    <MemoryRouter>
      <I18nProvider><HistoryPage /></I18nProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.body.style.overflow = '';
  api.listGenerations.mockResolvedValue(rows);
  api.signImageUrl.mockImplementation(async (id: string) => ({ url: `https://signed.example/${id}`, expiresIn: 600 }));
  refreshCredits.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('HistoryPage', () => {
  it('maps database rows to a narrow history DTO without internal metadata', () => {
    const mapped = toHistoryItem(rows[2]);
    expect(mapped).toMatchObject({
      id: 'success-1',
      subject: '雨夜霓虹下的红色雨伞',
      promptVersion: '2027-01-01.9',
      hasResult: true,
      createdAt: '2027-01-03T10:00:00.000Z',
    });
    for (const internalKey of [
      'user_id', 'client_request_id', 'request_fingerprint', 'provider_job_id',
      'attempt_count', 'lease_expires_at', 'reserved_credits', 'provider_mode', 'result_path',
    ]) {
      expect(mapped).not.toHaveProperty(internalKey);
    }
  });

  it('shows a loading skeleton while the private list is pending', async () => {
    let resolveList: ((value: GenerationRow[]) => void) | undefined;
    api.listGenerations.mockReturnValueOnce(new Promise((resolve) => { resolveList = resolve; }));
    renderPage();

    expect(screen.getByTestId('history-skeleton')).toHaveAttribute('role', 'status');
    expect(screen.getAllByText('正在整理你的作品…').length).toBeGreaterThan(0);

    await act(async () => resolveList?.([]));
    expect(await screen.findByText('这里还没有画面')).toBeInTheDocument();
  });

  it('renders an inviting empty state linked to the public studio', async () => {
    api.listGenerations.mockResolvedValueOnce([]);
    renderPage();

    expect(await screen.findByRole('heading', { name: '这里还没有画面' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '开始第一次创作' })).toHaveAttribute('href', '/studio');
    expect(screen.getByText('共 0 张作品')).toBeInTheDocument();
  });

  it('shows localized card metadata, refund status and signed images in descending order', async () => {
    api.listGenerations.mockResolvedValueOnce([...rows].reverse());
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: '我的作品' })).toBeInTheDocument();
    expect(screen.getByText('共 5 张作品')).toBeInTheDocument();
    const cards = screen.getAllByTestId(/^history-card-/);
    expect(cards.map((card) => card.getAttribute('data-testid'))).toEqual([
      'history-card-pending-1', 'history-card-processing-1', 'history-card-success-1', 'history-card-failed-1', 'history-card-success-2',
    ]);
    expect(within(cards[0]).getByText('排队中')).toBeInTheDocument();
    expect(within(cards[1]).getByText('生成中')).toBeInTheDocument();
    expect(within(cards[3]).getByText('生成失败')).toBeInTheDocument();
    expect(within(cards[3]).getByText('积分已退回')).toBeInTheDocument();
    expect(within(cards[2]).getByText('16:9')).toBeInTheDocument();
    expect(within(cards[2]).getByText('电影感')).toBeInTheDocument();
    const expectedDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(rows[2].created_at));
    expect(within(cards[2]).getByText(expectedDate)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: '雨夜霓虹下的红色雨伞的生成结果' })).toHaveAttribute('src', 'https://signed.example/success-1');
  });

  it('opens an accessible detail dialog, signs downloads separately and restores focus', async () => {
    const user = userEvent.setup();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderPage();
    const card = await screen.findByRole('button', { name: '查看 雨夜霓虹下的红色雨伞 的详情' });

    await user.click(card);
    const dialog = screen.getByRole('dialog', { name: '作品详情' });
    expect(within(dialog).getByText('雨夜霓虹下的红色雨伞')).toBeInTheDocument();
    expect(within(dialog).getByText('不要人物')).toBeInTheDocument();
    expect(within(dialog).getByText('这是一条需要完整显示并且可以自动换行的最终提示词。')).toBeInTheDocument();
    expect(within(dialog).getByText('2027-01-01.9')).toBeInTheDocument();
    expect(await within(dialog).findByRole('img', { name: '雨夜霓虹下的红色雨伞的生成结果' })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    api.signImageUrl.mockClear();
    await user.click(within(dialog).getByRole('button', { name: '下载原图' }));
    await waitFor(() => expect(api.signImageUrl).toHaveBeenCalledWith('success-1', true));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(card).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('shows failure detail without download and keeps the refund explanation visible', async () => {
    const user = userEvent.setup();
    renderPage();
    const card = await screen.findByRole('button', { name: '查看 未完成的沙漠 的详情' });
    await user.click(card);
    const dialog = screen.getByRole('dialog', { name: '作品详情' });
    expect(within(dialog).getByText('积分已退回')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '下载原图' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '关闭作品详情' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('signing failure is isolated to one card and can be retried', async () => {
    const user = userEvent.setup();
    api.signImageUrl.mockImplementation(async (id: string) => {
      if (id === 'success-1') throw new Error('sign failed');
      return { url: `https://signed.example/${id}`, expiresIn: 600 };
    });
    renderPage();

    const failedCard = await screen.findByTestId('history-card-success-1');
    expect(await within(failedCard).findByText('图片暂时无法显示')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: '竖幅水彩花朵的生成结果' })).toHaveAttribute('src', 'https://signed.example/success-2');

    api.signImageUrl.mockImplementation(async (id: string) => ({ url: `https://signed.example/${id}`, expiresIn: 600 }));
    await user.click(within(failedCard).getByRole('button', { name: '重试' }));
    expect(await within(failedCard).findByRole('img', { name: '雨夜霓虹下的红色雨伞的生成结果' })).toHaveAttribute('src', 'https://signed.example/success-1');
  });

  it('polls only active rows every two seconds, stops on terminal status, refreshes credits and cleans up', async () => {
    vi.useFakeTimers();
    const pending = row({ id: 'live-1', status: 'pending', subject: '等待中的画面', result_path: null });
    const processing = { ...pending, status: 'processing' as const };
    const succeeded = { ...pending, status: 'succeeded' as const, result_path: 'user-1/live-1.svg', result_mime: 'image/svg+xml', result_width: 1024, result_height: 1024, finished_at: '2027-01-01T10:01:00.000Z' };
    api.listGenerations.mockResolvedValueOnce([pending]);
    api.getGeneration.mockResolvedValueOnce(processing).mockResolvedValueOnce(succeeded);
    const view = renderPage();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText('等待中的画面')).toBeInTheDocument();
    expect(api.getGeneration).not.toHaveBeenCalled();

    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.getGeneration).toHaveBeenCalledTimes(1);
    expect(api.getGeneration).toHaveBeenLastCalledWith('live-1');
    expect(screen.getAllByText('生成中').length).toBeGreaterThan(0);

    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.getGeneration).toHaveBeenCalledTimes(2);
    expect(refreshCredits).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    expect(api.getGeneration).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it('cleans up a pending poll timer on unmount and keeps polling through temporary read errors', async () => {
    vi.useFakeTimers();
    const pending = row({ id: 'slow-1', status: 'pending', result_path: null });
    api.listGenerations.mockResolvedValueOnce([pending]);
    api.getGeneration.mockRejectedValueOnce(new Error('temporary offline')).mockResolvedValue({ ...pending, status: 'processing' });
    const view = renderPage();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.getGeneration).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.getGeneration).toHaveBeenCalledTimes(2);
    view.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    expect(api.getGeneration).toHaveBeenCalledTimes(2);
  });

  it('shows a full-page retry state when the history request fails', async () => {
    const user = userEvent.setup();
    api.listGenerations.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText('暂时无法读取作品历史')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('这里还没有画面')).toBeInTheDocument();
    expect(api.listGenerations).toHaveBeenCalledTimes(2);
  });
});
