import { useCallback, useEffect, useState } from 'react';

import { toast } from '@/lib/toast';
import {
  getExternalGalleryDownloadStatus,
  startExternalGalleryDownload,
} from '@/services/integration';
import type {
  ExternalGalleryFolder,
  ExternalLocalDownloadJob,
} from '@/services/integration';

export function useLocalDownload() {
  const [job, setJob] = useState<ExternalLocalDownloadJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [pollKey, setPollKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const result = await getExternalGalleryDownloadStatus();
        if (cancelled) return;
        setJob(result.data);
        timer = window.setTimeout(
          poll,
          result.data?.state === 'running' ? 1_000 : 4_000
        );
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

  const startDownload = useCallback(
    async (folders: ExternalGalleryFolder[]): Promise<boolean> => {
      if (!folders.length || starting || job?.state === 'running') return false;
      setStarting(true);
      try {
        const result = await startExternalGalleryDownload(
          folders.map((folder) => ({
            provider: folder.provider,
            seriesId: folder.seriesId,
          }))
        );
        setJob(result.data);
        toast.add({
          type: 'success',
          title: `已开始缓存 ${folders.length} 个合集到本地`,
        });
        setPollKey((value) => value + 1);
        return true;
      } catch {
        return false;
      } finally {
        setStarting(false);
      }
    },
    [job?.state, starting]
  );

  return { job, starting, startDownload };
}
