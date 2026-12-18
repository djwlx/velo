import { useEffect, useState } from 'react';

import { getPicProviderList } from '@/services/integration';
import type { PicProviderSummary } from '@/services/integration';

export function useGalleryProviders() {
  const [providers, setProviders] = useState<PicProviderSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    void getPicProviderList()
      .then((result) => {
        if (!cancelled) setProviders(result.data);
      })
      .catch(() => {
        // 提供方列表获取失败时仍可浏览全部图库内容。
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return providers;
}
