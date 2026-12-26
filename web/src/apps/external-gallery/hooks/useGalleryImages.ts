import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getExternalGalleryFavorites,
  getExternalGalleryImages,
} from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

const IMAGE_PAGE_SIZE = 30;

export type GalleryImageSource = 'random' | 'favorites';

export function useGalleryImages({
  source,
  provider,
  enabled = true,
}: {
  source: GalleryImageSource;
  provider?: string;
  enabled?: boolean;
}) {
  const [images, setImages] = useState<ExternalGalleryImage[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const pageRef = useRef(1);
  const seedRef = useRef<number | undefined>(undefined);
  const loadingMoreRef = useRef(false);
  const requestIdRef = useRef(0);
  const loadedSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      requestIdRef.current += 1;
      loadingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);
      return;
    }

    const requestSignature = `${source}:${provider ?? ''}:${reloadKey}`;
    if (loadedSignatureRef.current === requestSignature) return;

    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    loadingMoreRef.current = false;
    pageRef.current = 1;
    seedRef.current = undefined;
    setLoadingMore(false);
    setLoading(true);
    setError(null);
    setImages([]);
    setTotal(0);

    void (async () => {
      try {
        const result =
          source === 'favorites'
            ? await getExternalGalleryFavorites({
                page: 1,
                pageSize: IMAGE_PAGE_SIZE,
                signal: controller.signal,
              })
            : await getExternalGalleryImages({
                page: 1,
                pageSize: IMAGE_PAGE_SIZE,
                ...(provider ? { provider } : {}),
                signal: controller.signal,
              });
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        loadedSignatureRef.current = requestSignature;
        if ('seed' in result.data && typeof result.data.seed === 'number') {
          seedRef.current = result.data.seed;
        }
        pageRef.current = result.data.page;
        setImages(result.data.items);
        setTotal(result.data.total);
      } catch (loadError) {
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        setError(
          loadError instanceof Error ? loadError.message : '加载图库图片失败'
        );
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [enabled, provider, reloadKey, source]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  const loadMore = useCallback(async () => {
    if (
      !enabled ||
      loading ||
      loadingMoreRef.current ||
      images.length >= total ||
      (source === 'random' && seedRef.current === undefined)
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const requestId = requestIdRef.current;
    try {
      const nextPage = pageRef.current + 1;
      const result =
        source === 'favorites'
          ? await getExternalGalleryFavorites({
              page: nextPage,
              pageSize: IMAGE_PAGE_SIZE,
            })
          : await getExternalGalleryImages({
              page: nextPage,
              pageSize: IMAGE_PAGE_SIZE,
              seed: seedRef.current,
              ...(provider ? { provider } : {}),
            });
      if (requestId !== requestIdRef.current) return;
      pageRef.current = result.data.page;
      setTotal(result.data.total);
      setImages((current) => {
        const seen = new Set(current.map((image) => image.id));
        return current.concat(
          result.data.items.filter((image) => !seen.has(image.id))
        );
      });
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setError(
        loadError instanceof Error ? loadError.message : '加载更多图片失败'
      );
    } finally {
      if (requestId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [enabled, images.length, loading, provider, source, total]);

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

  const removeImage = useCallback((id: number) => {
    setImages((current) => current.filter((image) => image.id !== id));
    setTotal((current) => Math.max(0, current - 1));
  }, []);

  return {
    images,
    total,
    loading,
    loadingMore,
    error,
    hasMore: images.length < total,
    refresh,
    loadMore,
    updateFavorite,
    removeImage,
  };
}
