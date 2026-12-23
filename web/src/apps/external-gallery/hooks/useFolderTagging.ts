import { useCallback, useState } from 'react';

import { toast } from '@/lib/toast';
import { startExternalGalleryTagging } from '@/services/integration';
import type { ExternalGalleryFolder } from '@/services/integration';

export function useFolderTagging() {
  const [starting, setStarting] = useState(false);

  const startTagging = useCallback(
    async (folders: ExternalGalleryFolder[]): Promise<boolean> => {
      if (!folders.length || starting) return false;
      setStarting(true);
      try {
        await startExternalGalleryTagging(
          folders.map((folder) => ({
            provider: folder.provider,
            seriesId: folder.seriesId,
          }))
        );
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
    [starting]
  );

  return { starting, startTagging };
}
