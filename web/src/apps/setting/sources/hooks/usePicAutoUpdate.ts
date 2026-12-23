import { useCallback, useEffect, useState } from 'react';

import {
  getPicAutoUpdateStatus,
  runPicAutoUpdate,
  updatePicAutoUpdateConfig,
} from '@/services/integration';
import type { PicAutoUpdateStatus } from '@/services/integration';

export function usePicAutoUpdate() {
  const [status, setStatus] = useState<PicAutoUpdateStatus | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    getPicAutoUpdateStatus({ signal: controller.signal })
      .then((result) => {
        if (!cancelled) setStatus(result.data);
      })
      .catch(() => {
        // 请求层已经提示错误。
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadKey]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  const updateConfig = useCallback(
    async (payload: {
      enabled?: boolean;
      mailNotify?: boolean;
      messageNotify?: boolean;
      providers?: string[];
    }) => {
      const result = await updatePicAutoUpdateConfig(payload);
      setStatus(result.data);
      return result.data;
    },
    []
  );

  const runNow = useCallback(async () => {
    await runPicAutoUpdate();
    refresh();
  }, [refresh]);

  return { status, refresh, updateConfig, runNow };
}
