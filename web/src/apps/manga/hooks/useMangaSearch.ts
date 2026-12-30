import { useCallback, useEffect, useRef, useState } from 'react';

import { searchManga } from '@/services/manga';
import type { MangaProviderKey, MangaSeriesSummary } from '@/services/manga';

export const MANGA_SEARCH_PROVIDERS: ReadonlyArray<{
  key: MangaProviderKey;
  name: string;
}> = [
  { key: 'picacg', name: 'PicACG' },
  { key: 'ehentai', name: 'E-Hentai' },
  { key: 'jmcomic', name: '禁漫天堂' },
];

export type MangaSearchItem = MangaSeriesSummary & {
  providerName: string;
};

export type MangaProviderSearchStatus = {
  key: MangaProviderKey;
  name: string;
  state: 'idle' | 'searching' | 'done' | 'error';
  count: number;
  error?: string;
};

function createInitialStatuses(): MangaProviderSearchStatus[] {
  return MANGA_SEARCH_PROVIDERS.map((provider) => ({
    key: provider.key,
    name: provider.name,
    state: 'idle',
    count: 0,
  }));
}

export function useMangaSearch() {
  const [items, setItems] = useState<MangaSearchItem[]>([]);
  const [statuses, setStatuses] = useState<MangaProviderSearchStatus[]>(
    createInitialStatuses
  );
  const [hasSearched, setHasSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      requestIdRef.current += 1;
    };
  }, []);

  const search = useCallback(
    (rawKeyword: string, providerFilter?: MangaProviderKey) => {
      const keyword = rawKeyword.trim();
      if (!keyword) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      const providers = providerFilter
        ? MANGA_SEARCH_PROVIDERS.filter(
            (provider) => provider.key === providerFilter
          )
        : MANGA_SEARCH_PROVIDERS;

      setHasSearched(true);
      setItems([]);
      setStatuses(
        MANGA_SEARCH_PROVIDERS.map((provider) => ({
          key: provider.key,
          name: provider.name,
          state: providers.some((item) => item.key === provider.key)
            ? 'searching'
            : 'idle',
          count: 0,
        }))
      );

      for (const provider of providers) {
        searchManga(provider.key, keyword, 1, { signal: controller.signal })
          .then((response) => {
            if (requestIdRef.current !== requestId) return;
            const { items: providerItems, providerName } = response.data;
            setItems((previous) => [
              ...previous,
              ...providerItems.map((item) => ({ ...item, providerName })),
            ]);
            setStatuses((previous) =>
              previous.map((status) =>
                status.key === provider.key
                  ? {
                      ...status,
                      state: 'done',
                      count: providerItems.length,
                    }
                  : status
              )
            );
          })
          .catch((error: unknown) => {
            if (
              requestIdRef.current !== requestId ||
              controller.signal.aborted
            ) {
              return;
            }
            setStatuses((previous) =>
              previous.map((status) =>
                status.key === provider.key
                  ? {
                      ...status,
                      state: 'error',
                      error: error instanceof Error ? error.message : '搜索失败',
                    }
                  : status
              )
            );
          });
      }
    },
    []
  );

  const isSearching = statuses.some((status) => status.state === 'searching');

  return {
    items,
    statuses,
    hasSearched,
    isSearching,
    search,
  };
}
