import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

vi.mock('./lib/supabase', () => ({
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

describe('应用入口', () => {
  it('显示品牌入口与首页', () => {
    render(<App />);
    expect(screen.getByRole('link', { name: '墨光 INKGLOW' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '想象，值得更好的画面。' })).toBeInTheDocument();
  });
});
