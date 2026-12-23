import { useCallback, useEffect, useState } from 'react';

import { getTaskStats, getTasks } from '@/services/task';
import type { TaskListPage, TaskStats, TaskStatus } from '@/services/task';

export function useTaskList(
  status: TaskStatus | undefined,
  type: string | undefined,
  page: number,
  pageSize: number
) {
  const [data, setData] = useState<TaskListPage>();
  const [stats, setStats] = useState<TaskStats>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setLoading(true);
    setError(null);

    Promise.all([
      getTasks({
        ...(status ? { status } : {}),
        ...(type ? { type } : {}),
        page,
        pageSize,
        signal: controller.signal,
      }),
      getTaskStats({ signal: controller.signal }),
    ])
      .then(([taskResponse, statsResponse]) => {
        if (cancelled) return;
        setData(taskResponse.data);
        setStats(statsResponse.data);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载任务失败'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [status, type, page, pageSize, refreshKey]);

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);

  return { data, stats, loading, error, refresh };
}
