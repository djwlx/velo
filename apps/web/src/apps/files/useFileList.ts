import { useCallback, useEffect, useRef, useState } from 'react';

export interface FileListLoadParams {
  cid: string;
  page: number;
  pageSize: number;
}

export interface FileListPathEntry {
  cid: string;
  name: string;
}

export interface FileListLoadResult<T> {
  items: T[];
  page: number;
  total: number;
  path?: FileListPathEntry[];
}

interface UseFileListOptions<T> {
  cid: string;
  loadPage: (params: FileListLoadParams) => Promise<FileListLoadResult<T>>;
  pageSize?: number;
  getKey?: (item: T) => string;
}

const DEFAULT_PAGE_SIZE = 50;

export function useFileList<T>({
  cid,
  loadPage,
  pageSize = DEFAULT_PAGE_SIZE,
  getKey,
}: UseFileListOptions<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [breadcrumbs, setBreadcrumbs] = useState<FileListPathEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Map<string, T>>(
    () => new Map()
  );
  const requestId = useRef(0);
  const loadMoreInFlight = useRef(false);

  const hasMore = !hasError && items.length < total;

  useEffect(() => {
    setSelectedItems(new Map());
  }, [cid]);

  const fetchPage = useCallback(
    async (targetCid: string, nextPage: number, append: boolean) => {
      const currentRequestId = ++requestId.current;
      setHasError(false);

      if (append) {
        setIsLoadingMore(true);
      } else {
        setItems([]);
        setPage(1);
        setTotal(0);
        setIsLoading(true);
      }

      try {
        const result = await loadPage({
          cid: targetCid,
          page: nextPage,
          pageSize,
        });
        if (currentRequestId !== requestId.current) return;

        setItems((prev) =>
          append ? [...prev, ...result.items] : result.items
        );
        setPage(result.page);
        setTotal(result.total);
        if (!append && result.path) setBreadcrumbs(result.path);
      } catch {
        if (currentRequestId === requestId.current) setHasError(true);
      } finally {
        if (currentRequestId === requestId.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [loadPage, pageSize]
  );

  useEffect(() => {
    void fetchPage(cid, 1, false);
  }, [cid, fetchPage]);

  const refresh = useCallback(() => {
    setSelectedItems(new Map());
    void fetchPage(cid, 1, false);
  }, [cid, fetchPage]);

  const loadMore = useCallback(() => {
    if (!hasMore || isLoading || isLoadingMore) return;
    if (loadMoreInFlight.current) return;
    loadMoreInFlight.current = true;
    void fetchPage(cid, page + 1, true).finally(() => {
      loadMoreInFlight.current = false;
    });
  }, [cid, fetchPage, hasMore, isLoading, isLoadingMore, page]);

  const handleSelectChange = useCallback(
    (item: T, selected: boolean) => {
      if (!getKey) return;
      const key = getKey(item);
      setSelectedItems((current) => {
        const next = new Map(current);
        if (selected) next.set(key, item);
        else next.delete(key);
        return next;
      });
    },
    [getKey]
  );

  const handleSelectAll = useCallback(
    (selected: boolean, selectedRows?: T[]) => {
      if (!getKey) return;
      setSelectedItems((current) => {
        const next = new Map(current);
        const rows = selectedRows ?? items;
        for (const item of rows) {
          const key = getKey(item);
          if (selected) next.set(key, item);
          else next.delete(key);
        }
        return next;
      });
    },
    [getKey, items]
  );

  const handleScroll = useCallback(
    (event: React.UIEvent<HTMLElement>) => {
      if (!hasMore) return;
      const node = event.currentTarget;
      const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
      if (distance < 120) loadMore();
    },
    [hasMore, loadMore]
  );

  return {
    items,
    page,
    total,
    breadcrumbs,
    isLoading,
    isLoadingMore,
    hasError,
    hasMore,
    selectedItems,
    selectedKeys: [...selectedItems.keys()],
    setBreadcrumbs,
    refresh,
    loadMore,
    handleScroll,
    handleSelectChange,
    handleSelectAll,
  };
}
