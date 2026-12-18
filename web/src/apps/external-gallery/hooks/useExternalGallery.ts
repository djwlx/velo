import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getExternalGallery,
  getExternalGalleryDate,
  getExternalGalleryFolders,
} from '@/services/integration';
import type {
  ExternalGalleryDateGroup,
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

const GALLERY_PAGE_SIZE = 20;
const DATE_IMAGE_PAGE_SIZE = 12;
const DATE_FOLDER_PAGE_SIZE = 12;

export type ExpandedDateState = {
  images: ExternalGalleryImage[];
  page: number;
  total: number;
  loading: boolean;
};

export type ExpandedFolderState = {
  folders: ExternalGalleryFolder[];
  page: number;
  total: number;
  loading: boolean;
};

export function useExternalGallery(provider?: string) {
  const [groups, setGroups] = useState<ExternalGalleryDateGroup[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedDates, setExpandedDates] = useState<
    Record<string, ExpandedDateState>
  >({});
  const [expandedFolders, setExpandedFolders] = useState<
    Record<string, ExpandedFolderState>
  >({});
  const loadingMoreRef = useRef(false);

  const loadGallery = useCallback(
    async (nextPage: number, append: boolean, signal?: AbortSignal) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const result = await getExternalGallery({
          page: nextPage,
          pageSize: GALLERY_PAGE_SIZE,
          ...(provider ? { provider } : {}),
          ...(signal ? { signal } : {}),
        });
        if (signal?.aborted) return;
        setGroups((current) =>
          append ? [...current, ...result.data.items] : result.data.items
        );
        setTotal(result.data.total);
        setPage(result.data.page);
        setError(null);
      } catch (loadError) {
        if (signal?.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载外部图库失败'
        );
      } finally {
        if (!signal?.aborted) {
          if (append) setLoadingMore(false);
          else setLoading(false);
        }
      }
    },
    [provider]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setGroups([]);
    setTotal(0);
    setPage(1);
    setExpandedDates({});
    setExpandedFolders({});
    setError(null);
    void loadGallery(1, false, controller.signal);
    return () => controller.abort();
  }, [loadGallery]);

  const refresh = useCallback(() => loadGallery(1, false), [loadGallery]);
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || loading || groups.length >= total) return;
    loadingMoreRef.current = true;
    try {
      await loadGallery(page + 1, true);
    } finally {
      loadingMoreRef.current = false;
    }
  }, [groups.length, loadGallery, loading, page, total]);

  const expandDate = useCallback(
    async (group: ExternalGalleryDateGroup) => {
      const current = expandedDates[group.date];
      if (current?.loading) return;

      const existingImages = current?.images ?? group.previewImages;
      const loadedPage = current?.page ?? 1;
      const totalImages = current?.total ?? group.imageCount;
      if (existingImages.length >= totalImages) return;

      setExpandedDates((previous) => ({
        ...previous,
        [group.date]: {
          images: existingImages,
          page: loadedPage,
          total: totalImages,
          loading: true,
        },
      }));
      try {
        const result = await getExternalGalleryDate(group.date, {
          page: loadedPage + 1,
          pageSize: DATE_IMAGE_PAGE_SIZE,
          ...(provider ? { provider } : {}),
        });
        setExpandedDates((previous) => {
          const latest = previous[group.date] ?? {
            images: existingImages,
            page: loadedPage,
            total: totalImages,
            loading: true,
          };
          const seen = new Set(latest.images.map((image) => image.id));
          const images = latest.images.concat(
            result.data.items.filter((image) => !seen.has(image.id))
          );
          return {
            ...previous,
            [group.date]: {
              images,
              page: result.data.page,
              total: Math.max(result.data.total, images.length),
              loading: false,
            },
          };
        });
      } catch {
        setExpandedDates((previous) => {
          const latest = previous[group.date];
          if (!latest) return previous;
          return { ...previous, [group.date]: { ...latest, loading: false } };
        });
      }
    },
    [expandedDates, provider]
  );

  const expandFolders = useCallback(
    async (group: ExternalGalleryDateGroup) => {
      const current = expandedFolders[group.date];
      if (current?.loading) return;

      const existingFolders = current?.folders ?? group.folders;
      const loadedPage = current?.page ?? 1;
      const totalFolders = current?.total ?? group.seriesCount;
      if (existingFolders.length >= totalFolders) return;

      setExpandedFolders((previous) => ({
        ...previous,
        [group.date]: {
          folders: existingFolders,
          page: loadedPage,
          total: totalFolders,
          loading: true,
        },
      }));
      try {
        const result = await getExternalGalleryFolders(group.date, {
          page: loadedPage + 1,
          pageSize: DATE_FOLDER_PAGE_SIZE,
          ...(provider ? { provider } : {}),
        });
        setExpandedFolders((previous) => {
          const latest = previous[group.date] ?? {
            folders: existingFolders,
            page: loadedPage,
            total: totalFolders,
            loading: true,
          };
          const seen = new Set(
            latest.folders.map(
              (folder) => `${folder.provider}:${folder.seriesId}`
            )
          );
          const folders = latest.folders.concat(
            result.data.items.filter(
              (folder) => !seen.has(`${folder.provider}:${folder.seriesId}`)
            )
          );
          return {
            ...previous,
            [group.date]: {
              folders,
              page: result.data.page,
              total: Math.max(result.data.total, folders.length),
              loading: false,
            },
          };
        });
      } catch {
        setExpandedFolders((previous) => {
          const latest = previous[group.date];
          if (!latest) return previous;
          return { ...previous, [group.date]: { ...latest, loading: false } };
        });
      }
    },
    [expandedFolders, provider]
  );

  return {
    groups,
    total,
    page,
    loading,
    loadingMore,
    error,
    expandedDates,
    expandedFolders,
    refresh,
    loadMore,
    expandDate,
    expandFolders,
  };
}
