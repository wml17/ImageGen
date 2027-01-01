import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider';
import type { GenerationRow } from '../lib/types';
import { GenerationDetail } from './GenerationDetail';

const signImageUrlMock = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', () => ({ signImageUrl: signImageUrlMock }));

const base: GenerationRow = {
  id: 'g-detail', user_id: 'u1', client_request_id: 'r1', request_fingerprint: 'f1', status: 'succeeded',
  image_type: 'product_showcase', ratio: '3:4', style: 'photorealistic', scene: 'studio_solid', whitespace: 'bottom_body',
  subject: '白瓷茶壶', supplement: '', prompt_locale: 'zh', prompt: '一张白瓷茶壶的棚拍图。', prompt_version: '2027-01-01.1',
  reserved_credits: 1, provider_mode: 'mock', provider_job_id: null, attempt_count: 1, lease_expires_at: null, error_code: null,
  result_path: 'u1/g-detail.svg', result_mime: 'image/svg+xml', result_width: 960, result_height: 1280,
  created_at: '2027-01-01T10:00:00.000Z', started_at: null, finished_at: '2027-01-01T10:01:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.body.style.overflow = '';
  signImageUrlMock.mockResolvedValue({ url: 'https://signed.example/download', expiresIn: 600 });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

function renderDetail(row: GenerationRow, extra: { imageUrl?: string; imageLoading?: boolean; imageError?: boolean } = {}) {
  const onClose = vi.fn();
  const props = {
    row,
    imageUrl: 'https://signed.example/image',
    imageLoading: false,
    imageError: false,
    onRetryImage: vi.fn(),
    ...extra,
    onClose,
  };
  const view = render(
    <I18nProvider>
      <GenerationDetail {...props} />
    </I18nProvider>,
  );
  return { ...view, onClose };
}

describe('GenerationDetail', () => {
  it('renders complete success information and copies/downloads the original', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderDetail(base);
    const dialog = screen.getByRole('dialog', { name: '作品详情' });
    expect(within(dialog).getByText('白瓷茶壶')).toBeInTheDocument();
    expect(within(dialog).getByText('商品展示图')).toBeInTheDocument();
    expect(within(dialog).getByText('写实摄影')).toBeInTheDocument();
    expect(within(dialog).getByText('纯色棚拍')).toBeInTheDocument();
    expect(within(dialog).getByText('底部文案留白')).toBeInTheDocument();
    expect(within(dialog).getByText('2027-01-01.1')).toBeInTheDocument();
    expect(within(dialog).getByText('一张白瓷茶壶的棚拍图。')).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: '白瓷茶壶的生成结果' })).toHaveAttribute('src', 'https://signed.example/image');

    await user.click(within(dialog).getByRole('button', { name: '复制提示词' }));
    expect(writeText).toHaveBeenCalledWith('一张白瓷茶壶的棚拍图。');
    expect(within(dialog).getByRole('button', { name: '提示词已复制' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: '下载原图' }));
    await waitFor(() => expect(signImageUrlMock).toHaveBeenCalledWith('g-detail', true));
    await waitFor(() => expect(anchorClick).toHaveBeenCalledTimes(1));
    expect(anchorClick.mock.instances[0]).toBeInstanceOf(HTMLAnchorElement);
    anchorClick.mockRestore();
  });

  it('keeps a download failure in place and retries without closing', async () => {
    const user = userEvent.setup();
    signImageUrlMock.mockRejectedValueOnce(new Error('expired')).mockResolvedValueOnce({ url: 'https://signed.example/retry', expiresIn: 600 });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderDetail(base);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: '下载原图' }));
    expect(await within(dialog).findByText('下载地址获取失败，请重试。')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '下载原图' })).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: '下载原图' }));
    await waitFor(() => expect(anchorClick).toHaveBeenCalledTimes(1));
    expect(signImageUrlMock).toHaveBeenCalledTimes(2);
    anchorClick.mockRestore();
  });

  it('shows refund state for failure and offers no download', () => {
    renderDetail({ ...base, status: 'failed', result_path: null, error_code: 'PROVIDER_FAILED' });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByText('生成失败').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('积分已退回')).toBeInTheDocument();
    expect(within(dialog).getByText('生成失败，1 积分已退回。')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '下载原图' })).not.toBeInTheDocument();
  });

  it.each([
    ['pending', '排队中'],
    ['processing', '生成中'],
  ] as const)('shows %s progress without a download action', (status, label) => {
    renderDetail({ ...base, status, result_path: null });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByText(label).length).toBeGreaterThan(0);
    expect(within(dialog).queryByRole('button', { name: '下载原图' })).not.toBeInTheDocument();
  });

  it('closes from overlay only, never from inside the drawer', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDetail(base);
    const dialog = screen.getByRole('dialog');
    await user.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    await user.click(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
