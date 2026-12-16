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
}

const DEFAULT_PAGE_SIZE = 50;

export function useFileList<T>({
  cid,
  loadPage,
  pageSize = DEFAULT_PAGE_SIZE,
}: UseFileListOptions<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [breadcrumbs, setBreadcrumbs] = useState<FileListPathEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);
  const requestId = useRef(0);
  const loadMoreInFlight = useRef(false);

  const hasMore = !hasError && items.length < total;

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

  return {
    items,
    page,
    total,
    breadcrumbs,
    isLoading,
    isLoadingMore,
    hasError,
    hasMore,
    setBreadcrumbs,
    refresh,
    loadMore,
  };
}
