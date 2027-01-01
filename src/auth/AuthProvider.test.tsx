import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase';

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: vi.fn(),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

function Probe() {
  const { user, loading } = useAuth();
  return <p>{loading ? 'loading' : user ? user.email : 'guest'}</p>;
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.mocked(supabase.auth.getUser).mockReset();
  });

  it('clears loading and falls back to a guest when session bootstrap rejects', async () => {
    vi.mocked(supabase.auth.getUser).mockRejectedValue(new Error('storage unavailable'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(await screen.findByText('guest')).toBeInTheDocument();
    expect(supabase.auth.getUser).toHaveBeenCalledTimes(1);
  });
});
