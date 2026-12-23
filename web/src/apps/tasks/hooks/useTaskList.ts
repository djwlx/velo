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
    let timer: number | undefined;

    const load = async (initial: boolean) => {
      if (initial) {
        setLoading(true);
        setError(null);
      }
      try {
        const [taskResponse, statsResponse] = await Promise.all([
          getTasks({
            ...(status ? { status } : {}),
            ...(type ? { type } : {}),
            page,
            pageSize,
            signal: controller.signal,
          }),
          getTaskStats({ signal: controller.signal }),
        ]);
        if (cancelled) return;
        setData(taskResponse.data);
        setStats(statsResponse.data);
        setError(null);
        const hasActive =
          statsResponse.data.pending > 0 || statsResponse.data.running > 0;
        timer = window.setTimeout(
          () => void load(false),
          hasActive ? 1_500 : 5_000
        );
      } catch (loadError: unknown) {
        if (cancelled) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载任务失败'
        );
        timer = window.setTimeout(() => void load(false), 5_000);
      } finally {
        if (!cancelled && initial) setLoading(false);
      }
    };

    void load(true);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      controller.abort();
    };
  }, [status, type, page, pageSize, refreshKey]);

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);

  return { data, stats, loading, error, refresh };
}
