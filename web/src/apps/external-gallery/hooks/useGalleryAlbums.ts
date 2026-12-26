import { useCallback, useEffect, useRef, useState } from 'react';

import { getExternalGalleryAlbums } from '@/services/integration';
import type { ExternalGalleryFolder } from '@/services/integration';

const ALBUM_PAGE_SIZE = 24;

export function useGalleryAlbums(provider?: string, enabled = true) {
  const [folders, setFolders] = useState<ExternalGalleryFolder[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const pageRef = useRef(1);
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

    const requestSignature = `${provider ?? ''}:${reloadKey}`;
    if (loadedSignatureRef.current === requestSignature) return;

    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    loadingMoreRef.current = false;
    pageRef.current = 1;
    setLoadingMore(false);
    setLoading(true);
    setError(null);
    setFolders([]);
    setTotal(0);

    void (async () => {
      try {
        const result = await getExternalGalleryAlbums({
          page: 1,
          pageSize: ALBUM_PAGE_SIZE,
          ...(provider ? { provider } : {}),
          signal: controller.signal,
        });
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        loadedSignatureRef.current = requestSignature;
        pageRef.current = result.data.page;
        setFolders(result.data.items);
        setTotal(result.data.total);
      } catch (loadError) {
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        setError(
          loadError instanceof Error ? loadError.message : '加载图库相册失败'
        );
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [enabled, provider, reloadKey]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  const loadMore = useCallback(async () => {
    if (
      !enabled ||
      loading ||
      loadingMoreRef.current ||
      folders.length >= total
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const requestId = requestIdRef.current;
    try {
      const result = await getExternalGalleryAlbums({
        page: pageRef.current + 1,
        pageSize: ALBUM_PAGE_SIZE,
        ...(provider ? { provider } : {}),
      });
      if (requestId !== requestIdRef.current) return;
      pageRef.current = result.data.page;
      setTotal(result.data.total);
      setFolders((current) => {
        const seen = new Set(
          current.map((folder) => `${folder.provider}:${folder.seriesId}`)
        );
        return current.concat(
          result.data.items.filter(
            (folder) => !seen.has(`${folder.provider}:${folder.seriesId}`)
          )
        );
      });
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setError(
        loadError instanceof Error ? loadError.message : '加载更多相册失败'
      );
    } finally {
      if (requestId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [enabled, folders.length, loading, provider, total]);

  return {
    folders,
    total,
    loading,
    loadingMore,
    error,
    hasMore: folders.length < total,
    refresh,
    loadMore,
  };
}
