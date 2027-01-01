import { createContext, useContext } from 'react';

export type UpgradeReason = 'manual' | 'insufficient';

export interface CreditsContextValue {
  balance: number | null;
  loading: boolean;
  upgradeReason: UpgradeReason | null;
  refresh: () => Promise<void>;
  syncBalance: (value: number) => void;
  openUpgrade: (reason?: UpgradeReason) => void;
  closeUpgrade: () => void;
}

export const CreditsContext = createContext<CreditsContextValue | null>(null);

export function useCreditsContext(): CreditsContextValue {
  const value = useContext(CreditsContext);
  if (!value) throw new Error('useCredits must be used inside CreditsProvider.');
  return value;
}
