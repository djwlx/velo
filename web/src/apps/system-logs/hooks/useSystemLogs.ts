import { useCallback, useEffect, useState } from 'react';

import { getSystemLogs } from '@/services/log';
import type { SystemLogLevel, SystemLogsPage } from '@/services/log';

export function useSystemLogs(
  date: string,
  level: SystemLogLevel | undefined,
  page: number,
  pageSize: number
) {
  const [data, setData] = useState<SystemLogsPage | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getSystemLogs({
      date,
      ...(level ? { level } : {}),
      page,
      pageSize,
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response.data);
      })
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载系统日志失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [date, level, page, pageSize, reloadKey]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  return { data, loading, error, refresh };
}
