import { useEffect, useState } from 'react';

import { getMangaPages } from '@/services/manga';
import type { MangaProviderKey } from '@/services/manga';

import { MangaPageViewerModal } from '../manga-preview-modal';

export function OnlineMangaPreviewModal({
  provider,
  chapterId,
  title,
  onClose,
}: {
  provider: MangaProviderKey;
  chapterId: string;
  title: string;
  onClose: () => void;
}) {
  const [pageUrls, setPageUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPageUrls([]);
    void getMangaPages(provider, chapterId, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setPageUrls(response.data.pages.map((page) => page.url));
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : '加载在线漫画页面失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [provider, chapterId]);

  return (
    <MangaPageViewerModal
      title={title}
      loading={loading}
      error={error}
      pageUrls={pageUrls}
      loadingText="正在读取在线章节页面…"
      onClose={onClose}
    />
  );
}
