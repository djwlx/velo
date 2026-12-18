import { useCallback, useEffect, useState } from 'react';

import { getPicCacheStats } from '@/services/integration';
import type {
  PicCacheJob,
  PicProviderCacheStats,
} from '@/services/integration';

export function usePicCacheStats() {
  const [cacheStats, setCacheStats] = useState<
    Record<string, PicProviderCacheStats>
  >({});
  const [pollKey, setPollKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const result = await getPicCacheStats();
        if (cancelled) return;
        setCacheStats(
          Object.fromEntries(result.data.map((item) => [item.provider, item]))
        );
        const hasRunning = result.data.some(
          (item) => item.job?.state === 'running'
        );
        timer = window.setTimeout(poll, hasRunning ? 1_000 : 5_000);
      } catch {
        if (!cancelled) timer = window.setTimeout(poll, 5_000);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [pollKey]);

  const refreshCacheStats = useCallback(
    () => setPollKey((value) => value + 1),
    []
  );

  const updateProviderJob = useCallback(
    (provider: string, job: PicCacheJob) => {
      setCacheStats((current) => {
        const previous = current[provider];
        if (!previous) return current;
        return { ...current, [provider]: { ...previous, job } };
      });
      setPollKey((value) => value + 1);
    },
    []
  );

  return { cacheStats, refreshCacheStats, updateProviderJob };
}
