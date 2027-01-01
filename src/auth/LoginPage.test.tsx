import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '../i18n/I18nProvider';
import { AuthProvider } from './AuthProvider';
import { LoginPage } from './LoginPage';
import { supabase } from '../lib/supabase';

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

function renderLogin() {
  return render(
    <I18nProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </I18nProvider>,
  );
}

const signInMock = supabase.auth.signInWithPassword as Mock;
const signUpMock = supabase.auth.signUp as Mock;

beforeEach(() => {
  vi.clearAllMocks();
  signInMock.mockResolvedValue({ error: null });
  signUpMock.mockResolvedValue({ error: null });
});

describe('LoginPage', () => {
  it('空字段不会调用认证服务', () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: '登录' }));
    expect(signInMock).not.toHaveBeenCalled();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it('非法邮箱和短密码不会调用认证服务', () => {
    renderLogin();
    fireEvent.change(screen.getByLabelText('邮箱'), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText('密码'), { target: { value: '1234567' } });
    fireEvent.click(screen.getByRole('button', { name: '登录' }));
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('合法注册调用 signUp', async () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: '还没有账号？去注册' }));
    fireEvent.change(screen.getByLabelText('邮箱'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'password-123' } });
    fireEvent.click(screen.getByRole('button', { name: '注册' }));
    await waitFor(() => expect(signUpMock).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'password-123',
    }));
  });

  it('错误凭据显示本地化错误', async () => {
    signInMock.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    renderLogin();
    fireEvent.change(screen.getByLabelText('邮箱'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'password-123' } });
    fireEvent.click(screen.getByRole('button', { name: '登录' }));
    expect(await screen.findByText('邮箱或密码不正确，请重新输入。')).toBeInTheDocument();
  });

  it('密码可见性切换不改变输入值', () => {
    renderLogin();
    const password = screen.getByLabelText('密码');
    fireEvent.change(password, { target: { value: 'password-123' } });
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: '显示密码' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('password-123');
  });
});
