import { useCallback, useEffect, useState } from 'react';

import { getPicCacheStats } from '@/services/integration';
import type { PicProviderCacheStats } from '@/services/integration';

export function usePicCacheStats() {
  const [cacheStats, setCacheStats] = useState<
    Record<string, PicProviderCacheStats>
  >({});
  const [pollKey, setPollKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPicCacheStats({ signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setCacheStats(
          Object.fromEntries(result.data.map((item) => [item.provider, item]))
        );
      })
      .catch(() => {
        // 请求层已经提示错误。
      });
    return () => controller.abort();
  }, [pollKey]);

  const refreshCacheStats = useCallback(
    () => setPollKey((value) => value + 1),
    []
  );

  return { cacheStats, refreshCacheStats };
}
