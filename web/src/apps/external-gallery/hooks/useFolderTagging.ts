import { useCallback, useEffect, useRef, useState } from 'react';

import { toast } from '@/lib/toast';
import {
  getExternalGalleryTaggingStatus,
  startExternalGalleryTagging,
} from '@/services/integration';
import type { ExternalGalleryFolder, PicTagJob } from '@/services/integration';

export function useFolderTagging() {
  const [job, setJob] = useState<PicTagJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [pollKey, setPollKey] = useState(0);
  const jobIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      const jobId = jobIdRef.current;
      if (!jobId) return;
      try {
        const result = await getExternalGalleryTaggingStatus(jobId);
        if (cancelled) return;
        setJob(result.data);
        if (result.data?.state === 'running') {
          timer = window.setTimeout(poll, 1_000);
        }
      } catch {
        if (!cancelled) timer = window.setTimeout(poll, 3_000);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [pollKey]);

  const startTagging = useCallback(
    async (folders: ExternalGalleryFolder[]): Promise<boolean> => {
      if (!folders.length || starting || job?.state === 'running') return false;
      setStarting(true);
      try {
        const result = await startExternalGalleryTagging(
          folders.map((folder) => ({
            provider: folder.provider,
            seriesId: folder.seriesId,
          }))
        );
        jobIdRef.current = result.data.id;
        setJob(result.data);
        setPollKey((value) => value + 1);
        toast.add({
          type: 'success',
          title: `已开始为 ${folders.length} 个合集打标签`,
        });
        return true;
      } catch {
        return false;
      } finally {
        setStarting(false);
      }
    },
    [job?.state, starting]
  );

  return { job, starting, startTagging };
}
