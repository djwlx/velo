import { useCallback, useEffect, useRef, useState } from 'react';

import { listMangaFollows } from '@/services/manga';
import type { MangaFollowSeries } from '@/services/manga';

const PAGE_SIZE = 24;

export function useMangaFollows({
  keyword,
  filter,
  refreshKey = 0,
}: {
  keyword?: string;
  filter?: 'pendingUpdate';
  refreshKey?: number;
}) {
  const [items, setItems] = useState<MangaFollowSeries[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pageRef = useRef(1);
  const loadingMoreRef = useRef(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    loadingMoreRef.current = false;
    pageRef.current = 1;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setItems([]);
    setTotal(0);

    void (async () => {
      try {
        const result = await listMangaFollows({
          page: 1,
          pageSize: PAGE_SIZE,
          ...(keyword?.trim() ? { keyword: keyword.trim() } : {}),
          ...(filter ? { filter } : {}),
          signal: controller.signal,
        });
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        pageRef.current = result.data.page;
        setItems(result.data.items);
        setTotal(result.data.total);
      } catch (loadError) {
        if (controller.signal.aborted || requestId !== requestIdRef.current)
          return;
        setError(
          loadError instanceof Error ? loadError.message : '加载追更列表失败'
        );
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [filter, keyword, refreshKey]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMoreRef.current || items.length >= total) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const requestId = requestIdRef.current;
    try {
      const result = await listMangaFollows({
        page: pageRef.current + 1,
        pageSize: PAGE_SIZE,
        ...(keyword?.trim() ? { keyword: keyword.trim() } : {}),
        ...(filter ? { filter } : {}),
      });
      if (requestId !== requestIdRef.current) return;
      pageRef.current = result.data.page;
      setTotal(result.data.total);
      setItems((current) => {
        const seen = new Set(current.map((item) => item.followId));
        return current.concat(
          result.data.items.filter((item) => !seen.has(item.followId))
        );
      });
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setError(
        loadError instanceof Error ? loadError.message : '加载更多追更失败'
      );
    } finally {
      if (requestId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [filter, items.length, keyword, loading, total]);

  return {
    items,
    total,
    loading,
    loadingMore,
    error,
    hasMore: items.length < total,
    loadMore,
  };
}
