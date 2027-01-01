import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '../app/AppShell';
import { I18nProvider } from '../i18n/I18nProvider';
import { CreditsProvider, useCredits } from './CreditsProvider';

const authState = vi.hoisted(() => ({
  user: null as null | { id: string },
}));

const getCreditBalanceMock = vi.hoisted(() => vi.fn());

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    user: authState.user,
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../lib/api', () => ({
  getCreditBalance: getCreditBalanceMock,
}));

function CreditProbe() {
  const credits = useCredits();
  return (
    <div>
      <output data-testid="credit-balance">{String(credits.balance)}</output>
      <button type="button" onClick={() => credits.syncBalance(Number.NaN)}>
        invalid-nan
      </button>
      <button type="button" onClick={() => credits.syncBalance(-1)}>
        invalid-negative
      </button>
      <button type="button" onClick={() => credits.openUpgrade('insufficient')}>
        open-insufficient
      </button>
      <button type="button" onClick={() => credits.syncBalance(7)}>
        set-seven
      </button>
      <button type="button" onClick={() => credits.syncBalance(4)}>
        set-four
      </button>
      <button type="button" onClick={() => void credits.refresh()}>
        refresh-balance
      </button>
    </div>
  );
}

function renderWithShell() {
  return render(
    <I18nProvider>
      <CreditsProvider>
        <MemoryRouter initialEntries={['/studio']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/studio" element={<div>studio page</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </CreditsProvider>
    </I18nProvider>,
  );
}

function renderProbe() {
  return render(
    <I18nProvider>
      <CreditsProvider>
        <CreditProbe />
      </CreditsProvider>
    </I18nProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  authState.user = { id: 'user-1' };
  getCreditBalanceMock.mockResolvedValue(5);
  document.body.style.overflow = '';
});

describe('credits balance and upgrade dialog', () => {
  it('shows the signed-in balance in the application header', async () => {
    renderWithShell();

    const badge = await screen.findByRole('button', {
      name: '当前余额 5 积分，点击查看升级方案',
    });
    expect(badge).toHaveTextContent('◈');
    expect(badge).toHaveTextContent('5 积分');
    expect(getCreditBalanceMock).toHaveBeenCalledTimes(1);
  });

  it('opens three future plan directions without prices or enabled purchase actions', async () => {
    const user = userEvent.setup();
    renderWithShell();
    const badge = await screen.findByRole('button', {
      name: '当前余额 5 积分，点击查看升级方案',
    });

    await user.click(badge);

    const dialog = screen.getByRole('dialog', { name: '为下一张画面补充灵感' });
    expect(dialog).toHaveTextContent('当前余额：5 积分');
    expect(dialog).toHaveTextContent('升级方案正在准备中，你仍可继续查看历史作品。');
    expect(dialog).not.toHaveTextContent('已经用完');
    expect(dialog).toHaveTextContent('每生成一张图片消耗 1 积分');
    expect(dialog).toHaveTextContent('生成失败会自动退回 1 积分');
    expect(dialog).toHaveTextContent('轻量补充包');
    expect(dialog).toHaveTextContent('常用创作包');
    expect(dialog).toHaveTextContent('高频专业包');

    const comingSoon = screen.getAllByRole('button', { name: '即将开放' });
    expect(comingSoon).toHaveLength(3);
    for (const button of comingSoon) expect(button).toBeDisabled();
    expect(dialog.textContent).not.toMatch(/[¥￥$€£]/);
    expect(dialog.textContent).not.toMatch(/\b(?:USD|CNY|RMB)\b/i);
  });

  it('keeps Tab and Shift+Tab focus cycling inside the open dialog', async () => {
    const user = userEvent.setup();
    renderWithShell();
    const badge = await screen.findByRole('button', {
      name: '当前余额 5 积分，点击查看升级方案',
    });

    await user.click(badge);
    const dialog = screen.getByRole('dialog');
    const title = screen.getByRole('heading', { name: '为下一张画面补充灵感' });
    const close = screen.getByRole('button', { name: '关闭' });
    const back = screen.getByRole('button', { name: '先返回浏览作品' });
    expect(title).toHaveFocus();

    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(back).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(back).toHaveFocus();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('closes with Escape, unlocks scrolling and restores focus to the balance button', async () => {
    const user = userEvent.setup();
    renderWithShell();
    const badge = await screen.findByRole('button', {
      name: '当前余额 5 积分，点击查看升级方案',
    });

    await user.click(badge);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(badge).toHaveFocus();
  });

  it('closes from the back action and ignores clicks inside the panel', async () => {
    const user = userEvent.setup();
    renderWithShell();
    const badge = await screen.findByRole('button', {
      name: '当前余额 5 积分，点击查看升级方案',
    });
    await user.click(badge);
    const dialog = screen.getByRole('dialog');

    await user.click(dialog);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '先返回浏览作品' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(badge).toHaveFocus();
  });

  it('shows a recoverable retry state when loading the balance fails', async () => {
    const user = userEvent.setup();
    getCreditBalanceMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(5);
    renderWithShell();

    const retry = await screen.findByRole('button', { name: '重试读取余额' });
    await user.click(retry);

    expect(
      await screen.findByRole('button', { name: '当前余额 5 积分，点击查看升级方案' }),
    ).toBeInTheDocument();
    expect(getCreditBalanceMock).toHaveBeenCalledTimes(2);
  });

  it('does not request or display credits for an anonymous visitor', async () => {
    authState.user = null;
    renderWithShell();

    await waitFor(() => expect(getCreditBalanceMock).not.toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /积分/ })).not.toBeInTheDocument();
    expect(screen.getByText('studio page')).toBeInTheDocument();
  });

  it('discards a late balance response from the previous user', async () => {
    let resolveFirst: ((value: number) => void) | undefined;
    getCreditBalanceMock
      .mockImplementationOnce(
        () =>
          new Promise<number>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(8);
    const view = renderWithShell();
    await waitFor(() => expect(getCreditBalanceMock).toHaveBeenCalledTimes(1));

    authState.user = { id: 'user-2' };
    view.rerender(
      <I18nProvider>
        <CreditsProvider>
          <MemoryRouter initialEntries={['/studio']}>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/studio" element={<div>studio page</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </CreditsProvider>
      </I18nProvider>,
    );

    expect(
      await screen.findByRole('button', { name: '当前余额 8 积分，点击查看升级方案' }),
    ).toBeInTheDocument();
    await act(async () => {
      resolveFirst?.(99);
    });
    expect(
      screen.getByRole('button', { name: '当前余额 8 积分，点击查看升级方案' }),
    ).toBeInTheDocument();
  });

  it('accepts only finite non-negative integer balance updates and exposes insufficient reason', async () => {
    const user = userEvent.setup();
    renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId('credit-balance')).toHaveTextContent('5'),
    );

    await user.click(screen.getByRole('button', { name: 'invalid-nan' }));
    expect(screen.getByTestId('credit-balance')).toHaveTextContent('5');
    await user.click(screen.getByRole('button', { name: 'invalid-negative' }));
    expect(screen.getByTestId('credit-balance')).toHaveTextContent('5');
    await user.click(screen.getByRole('button', { name: 'set-seven' }));
    expect(screen.getByTestId('credit-balance')).toHaveTextContent('7');

    await user.click(screen.getByRole('button', { name: 'open-insufficient' }));
    const dialog = screen.getByRole('dialog', { name: '这次的灵感，先记下来' });
    expect(dialog).toHaveTextContent('你的积分已经用完');
    expect(dialog).toHaveTextContent('当前余额：0 积分');
  });

  it('a newer synced balance is not overwritten by an older in-flight refresh', async () => {
    const user = userEvent.setup();
    renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId('credit-balance')).toHaveTextContent('5'),
    );

    let resolveRefresh: ((value: number) => void) | undefined;
    getCreditBalanceMock.mockImplementationOnce(
      () =>
        new Promise<number>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    await user.click(screen.getByRole('button', { name: 'refresh-balance' }));
    await waitFor(() => expect(getCreditBalanceMock).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'set-four' }));
    expect(screen.getByTestId('credit-balance')).toHaveTextContent('4');

    await act(async () => {
      resolveRefresh?.(99);
    });
    expect(screen.getByTestId('credit-balance')).toHaveTextContent('4');
  });
});
