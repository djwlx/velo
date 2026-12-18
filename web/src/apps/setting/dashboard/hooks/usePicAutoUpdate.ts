import { useCallback, useEffect, useState } from 'react';

import {
  getPicAutoUpdateStatus,
  runPicAutoUpdate,
  updatePicAutoUpdateConfig,
} from '@/services/integration';
import type { PicAutoUpdateStatus } from '@/services/integration';

export function usePicAutoUpdate() {
  const [status, setStatus] = useState<PicAutoUpdateStatus | null>(null);
  const [pollKey, setPollKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const result = await getPicAutoUpdateStatus();
        if (cancelled) return;
        setStatus(result.data);
        timer = window.setTimeout(poll, result.data.running ? 1_000 : 5_000);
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

  const updateConfig = useCallback(
    async (payload: {
      enabled?: boolean;
      mailNotify?: boolean;
      messageNotify?: boolean;
      providers?: string[];
    }) => {
      const result = await updatePicAutoUpdateConfig(payload);
      setStatus(result.data);
      setPollKey((value) => value + 1);
      return result.data;
    },
    []
  );

  const runNow = useCallback(async () => {
    await runPicAutoUpdate();
    setPollKey((value) => value + 1);
    try {
      const result = await getPicAutoUpdateStatus();
      setStatus(result.data);
    } catch {
      // 状态轮询会继续刷新。
    }
  }, []);

  return { status, updateConfig, runNow };
}
