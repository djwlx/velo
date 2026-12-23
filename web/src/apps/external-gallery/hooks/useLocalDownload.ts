import { useCallback, useState } from 'react';

import { toast } from '@/lib/toast';
import { startExternalGalleryDownload } from '@/services/integration';
import type { ExternalGalleryFolder } from '@/services/integration';

export function useLocalDownload() {
  const [starting, setStarting] = useState(false);

  const startDownload = useCallback(
    async (folders: ExternalGalleryFolder[]): Promise<boolean> => {
      if (!folders.length || starting) return false;
      setStarting(true);
      try {
        await startExternalGalleryDownload(
          folders.map((folder) => ({
            provider: folder.provider,
            seriesId: folder.seriesId,
          }))
        );
        toast.add({
          type: 'success',
          title: `已开始缓存 ${folders.length} 个合集到本地`,
        });
        return true;
      } catch {
        return false;
      } finally {
        setStarting(false);
      }
    },
    [starting]
  );

  return { starting, startDownload };
}
