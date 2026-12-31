import { useCallback, useEffect, useRef, useState } from 'react';

import { getExternalGalleryFolder } from '@/services/integration';
import type {
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

const ALBUM_IMAGE_PAGE_SIZE = 30;

export function useAlbumImages(provider: string, seriesId: string) {
  const [folder, setFolder] = useState<ExternalGalleryFolder | null>(null);
  const [images, setImages] = useState<ExternalGalleryImage[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(Boolean(provider && seriesId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const pageRef = useRef(1);
  const loadingMoreRef = useRef(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!provider || !seriesId) {
      requestIdRef.current += 1;
      setLoading(false);
      setLoadingMore(false);
      setError('缺少相册参数');
      return;
    }

    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    loadingMoreRef.current = false;
    pageRef.current = 1;
    setLoadingMore(false);
    setLoading(true);
    setError(null);
    setFolder(null);
    setImages([]);
    setTotal(0);

    void (async () => {
      try {
        const result = await getExternalGalleryFolder(provider, seriesId, {
          page: 1,
          pageSize: ALBUM_IMAGE_PAGE_SIZE,
          signal: controller.signal,
        });
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        pageRef.current = result.data.page;
        setFolder(result.data.folder);
        setImages(result.data.images);
        setTotal(result.data.total);
      } catch (loadError) {
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        setError(
          loadError instanceof Error ? loadError.message : '加载相册失败'
        );
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [provider, reloadKey, seriesId]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  const loadMore = useCallback(async () => {
    if (
      !provider ||
      !seriesId ||
      loading ||
      loadingMoreRef.current ||
      images.length >= total
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const requestId = requestIdRef.current;
    try {
      const result = await getExternalGalleryFolder(provider, seriesId, {
        page: pageRef.current + 1,
        pageSize: ALBUM_IMAGE_PAGE_SIZE,
      });
      if (requestId !== requestIdRef.current) return;
      pageRef.current = result.data.page;
      setTotal(result.data.total);
      setImages((current) => {
        const seen = new Set(current.map((image) => image.id));
        return current.concat(
          result.data.images.filter((image) => !seen.has(image.id))
        );
      });
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setError(
        loadError instanceof Error ? loadError.message : '加载更多相册图片失败'
      );
    } finally {
      if (requestId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [images.length, loading, provider, seriesId, total]);

  const updateFavorite = useCallback(
    (id: number, favorite: boolean, cloudflareUrl?: string) => {
      setImages((current) =>
        current.map((image) =>
          image.id === id
            ? {
                ...image,
                favorite,
                ...(cloudflareUrl ? { cloudflareUrl } : {}),
              }
            : image
        )
      );
    },
    []
  );

  return {
    folder,
    images,
    total,
    loading,
    loadingMore,
    error,
    hasMore: images.length < total,
    refresh,
    loadMore,
    updateFavorite,
  };
}
