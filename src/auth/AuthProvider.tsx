import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { MessageKey } from '../i18n/messages';

export interface AuthResult {
  errorKey?: MessageKey;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function localizeAuthError(error: { message?: string } | null): MessageKey {
  const message = error?.message ?? '';
  if (/invalid login credentials/i.test(message)) return 'auth.errorInvalidCredentials';
  if (/already registered/i.test(message)) return 'auth.errorAlreadyRegistered';
  if (/password should be at least|password.*weak/i.test(message)) return 'auth.errorWeakPassword';
  if (/rate limit/i.test(message)) return 'auth.errorRateLimit';
  return 'auth.errorGeneric';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { errorKey: localizeAuthError(error) };
    if (data?.user) setUser(data.user);
    return {};
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { errorKey: localizeAuthError(error) };
    if (data?.user) setUser(data.user);
    return {};
  }, []);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    const { error } = await supabase.auth.signOut();
    if (error) return { errorKey: localizeAuthError(error) };
    setUser(null);
    return {};
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, signIn, signUp, signOut }),
    [user, loading, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}

// eslint-disable-next-line react-refresh/only-export-components
export function localizeSupabaseAuthError(error: { message?: string } | null): MessageKey {
  return localizeAuthError(error);
}
