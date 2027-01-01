import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../auth/AuthProvider';
import { getCreditBalance } from '../lib/api';
import { CreditsContext, useCreditsContext, type CreditsContextValue, type UpgradeReason } from './credits-context';
import { UpgradeDialog } from './UpgradeDialog';

function isValidBalance(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function CreditsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [upgradeReason, setUpgradeReason] = useState<UpgradeReason | null>(null);
  const requestIdRef = useRef(0);
  const userIdRef = useRef<string | null>(null);

  const loadBalance = useCallback(async (userId: string | null) => {
    const requestId = ++requestIdRef.current;

    if (!userId) {
      setBalance(null);
      setLoading(false);
      setUpgradeReason(null);
      return;
    }

    setLoading(true);
    try {
      const nextBalance = await getCreditBalance();
      if (requestId !== requestIdRef.current) return;
      setBalance(isValidBalance(nextBalance) ? nextBalance : null);
    } catch {
      if (requestId === requestIdRef.current) setBalance(null);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const userId = user?.id ?? null;
    userIdRef.current = userId;
    void loadBalance(userId);

    return () => {
      requestIdRef.current += 1;
      userIdRef.current = null;
    };
  }, [loadBalance, user?.id]);

  const refresh = useCallback(async () => {
    await loadBalance(userIdRef.current);
  }, [loadBalance]);

  const syncBalance = useCallback((value: number) => {
    if (!isValidBalance(value)) return;
    requestIdRef.current += 1;
    setBalance(value);
    setLoading(false);
  }, []);

  const openUpgrade = useCallback((reason: UpgradeReason = 'manual') => {
    setUpgradeReason(reason);
  }, []);

  const closeUpgrade = useCallback(() => {
    setUpgradeReason(null);
  }, []);

  const value = useMemo<CreditsContextValue>(
    () => ({
      balance,
      loading,
      upgradeReason,
      refresh,
      syncBalance,
      openUpgrade,
      closeUpgrade,
    }),
    [balance, loading, upgradeReason, refresh, syncBalance, openUpgrade, closeUpgrade],
  );

  return (
    <CreditsContext.Provider value={value}>
      {children}
      <UpgradeDialog />
    </CreditsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCredits(): CreditsContextValue {
  return useCreditsContext();
}

export type { CreditsContextValue, UpgradeReason } from './credits-context';
