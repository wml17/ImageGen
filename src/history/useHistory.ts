import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useCredits } from '../credits/CreditsProvider';
import { getGeneration, listGenerations, signImageUrl } from '../lib/api';
import type { GenerationRow } from '../lib/types';
import { toHistoryItem, type HistoryItem } from './types';

const ACTIVE = new Set<GenerationRow['status']>(['pending', 'processing']);
const POLL_MS = 2000;
const MAX_SIGNING_REQUESTS = 3;

function newestFirst(items: HistoryItem[]): HistoryItem[] {
  return [...items].sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );
}

export interface HistoryController {
  rows: HistoryItem[];
  urls: Record<string, string>;
  imageErrors: Record<string, boolean>;
  loading: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  retryImage: (id: string) => void;
}

export function useHistory(): HistoryController {
  const { user } = useAuth();
  const { refresh: refreshCredits } = useCredits();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<HistoryItem[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [signingTick, setSigningTick] = useState(0);
  const epochRef = useRef(0);
  const aliveRef = useRef(true);
  const signingIdsRef = useRef(new Set<string>());

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      epochRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const epoch = ++epochRef.current;
    signingIdsRef.current.clear();
    setRows([]);
    setUrls({});
    setImageErrors({});
    setError(false);

    if (!userId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    void listGenerations()
      .then((data) => {
        if (cancelled || epoch !== epochRef.current) return;
        setRows(newestFirst(data.map(toHistoryItem)));
      })
      .catch(() => {
        if (cancelled || epoch !== epochRef.current) return;
        setRows([]);
        setError(true);
      })
      .finally(() => {
        if (cancelled || epoch !== epochRef.current) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, reloadToken]);

  const refresh = useCallback(async () => {
    if (userId) setReloadToken((value) => value + 1);
  }, [userId]);

  const retryImage = useCallback((id: string) => {
    setUrls((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setImageErrors((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setSigningTick((value) => value + 1);
  }, []);

  // Sign successful private objects through a small worker pool. Each completion
  // changes a dependency and lets the next request enter one of the three slots.
  useEffect(() => {
    if (!userId || loading || error) return;
    const capacity = MAX_SIGNING_REQUESTS - signingIdsRef.current.size;
    if (capacity <= 0) return;
    const epoch = epochRef.current;
    const candidates = rows
      .filter(
        (row) =>
          row.status === 'succeeded' &&
          row.hasResult &&
          !urls[row.id] &&
          !imageErrors[row.id] &&
          !signingIdsRef.current.has(row.id),
      )
      .slice(0, capacity);

    for (const row of candidates) {
      signingIdsRef.current.add(row.id);
      void signImageUrl(row.id, false)
        .then(({ url }) => {
          if (!aliveRef.current || epoch !== epochRef.current) return;
          setUrls((current) => ({ ...current, [row.id]: url }));
        })
        .catch(() => {
          if (!aliveRef.current || epoch !== epochRef.current) return;
          setImageErrors((current) => ({ ...current, [row.id]: true }));
        })
        .finally(() => {
          signingIdsRef.current.delete(row.id);
          if (aliveRef.current && epoch === epochRef.current) {
            setSigningTick((value) => value + 1);
          }
        });
    }
  }, [error, imageErrors, loading, rows, signingTick, urls, userId]);

  const activeIds = useMemo(
    () => rows.filter((row) => ACTIVE.has(row.status)).map((row) => row.id),
    [rows],
  );
  const activeKey = activeIds.join('|');

  useEffect(() => {
    if (!userId || loading || error || !activeKey) return;
    const ids = activeKey.split('|');
    const epoch = epochRef.current;
    let cancelled = false;
    let timer: number | undefined;

    const poll = async () => {
      const settled = await Promise.allSettled(ids.map((id) => getGeneration(id)));
      if (cancelled || !aliveRef.current || epoch !== epochRef.current) return;

      const updates = new Map<string, HistoryItem>();
      let becameTerminal = false;
      settled.forEach((result) => {
        if (result.status !== 'fulfilled') return;
        const item = toHistoryItem(result.value);
        updates.set(item.id, item);
        if (!ACTIVE.has(item.status)) becameTerminal = true;
      });

      if (updates.size > 0) {
        setRows((current) =>
          newestFirst(current.map((row) => updates.get(row.id) ?? row)),
        );
      }
      if (becameTerminal) void refreshCredits();
      timer = window.setTimeout(() => void poll(), POLL_MS);
    };

    timer = window.setTimeout(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [activeKey, error, loading, refreshCredits, userId]);

  return { rows, urls, imageErrors, loading, error, refresh, retryImage };
}
