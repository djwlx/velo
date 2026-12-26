import { useEffect, useMemo, useState } from 'react';
import type { Ref } from 'react';
import {
  IconCloudUploadStroked,
  IconDownload,
  IconGallery,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { Button, Modal, RadioGroup, Select, Space } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  setExternalGalleryFavorite,
  trashExternalGalleryFolders,
  uploadMissingFavoriteImagesToCloudflare,
} from '@/services/integration';
import type {
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

import { AlbumSection } from './components/album-section';
import { GalleryImageGrid } from './components/image-grid';
import { useFolderTagging } from './hooks/useFolderTagging';
import { useGalleryAlbums } from './hooks/useGalleryAlbums';
import { useGalleryImages } from './hooks/useGalleryImages';
import { useGalleryProviders } from './hooks/useGalleryProviders';
import { useInfiniteScroll } from './hooks/useInfiniteScroll';
import { useLocalDownload } from './hooks/useLocalDownload';
import {
  consumeGalleryRefreshRequest,
  GALLERY_FAVORITE_CHANGED_EVENT,
  GALLERY_REFRESH_EVENT,
} from './events';
import type { GalleryFavoriteChange } from './events';
import { folderKey, groupFoldersByDate, VIEW_OPTIONS } from './utils';
import type { ViewMode } from './utils';
import styles from './index.module.scss';

export function ExternalGalleryPage() {
  const [, navigate] = useLocation();
  const [providerFilter, setProviderFilter] = useState<string | undefined>();
  const [viewMode, setViewMode] = useState<ViewMode>('images');
  const [selectedFolders, setSelectedFolders] = useState<
    Record<string, ExternalGalleryFolder>
  >({});
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashing, setTrashing] = useState(false);
  const [checkingCloudflare, setCheckingCloudflare] = useState(false);

  const isImages = viewMode === 'images';
  const isFavorites = viewMode === 'favorites';
  const isFolders = viewMode === 'folders';
  const isImageFeed = isImages || isFavorites;
  const imagesFeed = useGalleryImages({
    source: 'random',
    provider: providerFilter,
    enabled: isImages,
  });
  const favoritesFeed = useGalleryImages({
    source: 'favorites',
    enabled: isFavorites,
  });
  const albumsFeed = useGalleryAlbums(providerFilter, isFolders);
  const providers = useGalleryProviders();
  const { starting: startingDownload, startDownload } = useLocalDownload();
  const { starting: startingTag, startTagging } = useFolderTagging();

  const providerOptions = [
    { label: '全部提供方', value: '' },
    ...providers
      .filter((provider) => provider.enabled)
      .map((provider) => ({
        label: provider.providerName,
        value: provider.provider,
      })),
  ];

  const allFolders = albumsFeed.folders;
  const albumGroups = useMemo(
    () => groupFoldersByDate(allFolders),
    [allFolders]
  );
  const hasFolders = allFolders.length > 0;
  const allSelected =
    hasFolders &&
    allFolders.every((folder) => Boolean(selectedFolders[folderKey(folder)]));
  const selectedCount = Object.keys(selectedFolders).length;

  const activeImagesFeed = isFavorites ? favoritesFeed : imagesFeed;
  const activeFeed = isImageFeed ? activeImagesFeed : albumsFeed;
  const activeLoading = activeFeed.loading;
  const activeError = activeFeed.error;
  const activeRefresh = activeFeed.refresh;
  const activeLoadMore = activeFeed.loadMore;
  const activeItemCount = isImageFeed
    ? activeImagesFeed.images.length
    : albumsFeed.folders.length;

  const refreshImages = imagesFeed.refresh;
  const refreshFavorites = favoritesFeed.refresh;
  const refreshAlbums = albumsFeed.refresh;
  const updateImagesFavorite = imagesFeed.updateFavorite;
  const updateFavoritesFavorite = favoritesFeed.updateFavorite;
  const removeFavoriteImage = favoritesFeed.removeImage;

  useEffect(() => {
    const refreshAllFeeds = () => {
      refreshImages();
      refreshFavorites();
      refreshAlbums();
    };
    const handleRefresh = () => {
      if (!consumeGalleryRefreshRequest()) return;
      refreshAllFeeds();
    };
    const handleFavoriteChanged = (event: Event) => {
      const detail = (event as CustomEvent<GalleryFavoriteChange>).detail;
      if (!detail) return;
      updateImagesFavorite(detail.id, detail.favorite, detail.cloudflareUrl);
      updateFavoritesFavorite(detail.id, detail.favorite, detail.cloudflareUrl);
      if (!detail.favorite) removeFavoriteImage(detail.id);
    };

    window.addEventListener(GALLERY_REFRESH_EVENT, handleRefresh);
    window.addEventListener(
      GALLERY_FAVORITE_CHANGED_EVENT,
      handleFavoriteChanged
    );
    if (consumeGalleryRefreshRequest()) refreshAllFeeds();

    return () => {
      window.removeEventListener(GALLERY_REFRESH_EVENT, handleRefresh);
      window.removeEventListener(
        GALLERY_FAVORITE_CHANGED_EVENT,
        handleFavoriteChanged
      );
    };
  }, [
    refreshAlbums,
    refreshFavorites,
    refreshImages,
    removeFavoriteImage,
    updateFavoritesFavorite,
    updateImagesFavorite,
  ]);

  const imageSentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: isImages && imagesFeed.hasMore && !imagesFeed.error,
    loading: imagesFeed.loading || imagesFeed.loadingMore,
    onLoadMore: imagesFeed.loadMore,
  });
  const favoriteSentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: isFavorites && favoritesFeed.hasMore && !favoritesFeed.error,
    loading: favoritesFeed.loading || favoritesFeed.loadingMore,
    onLoadMore: favoritesFeed.loadMore,
  });
  const albumSentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: isFolders && albumsFeed.hasMore && !albumsFeed.error,
    loading: albumsFeed.loading || albumsFeed.loadingMore,
    onLoadMore: albumsFeed.loadMore,
  });

  const openAlbum = (provider: string, seriesId: string) => {
    if (!seriesId) return;
    const params = new URLSearchParams({ provider, seriesId });
    navigate(`/external-gallery/album?${params.toString()}`);
  };

  const handleToggleFavorite = async (image: ExternalGalleryImage) => {
    const nextFavorite = !image.favorite;
    imagesFeed.updateFavorite(image.id, nextFavorite);
    favoritesFeed.updateFavorite(image.id, nextFavorite);
    try {
      const result = await setExternalGalleryFavorite(image.id, nextFavorite);
      if (result.data.cloudflareUrl) {
        imagesFeed.updateFavorite(
          image.id,
          nextFavorite,
          result.data.cloudflareUrl
        );
        favoritesFeed.updateFavorite(
          image.id,
          nextFavorite,
          result.data.cloudflareUrl
        );
      }
      if (!nextFavorite) favoritesFeed.removeImage(image.id);
      toast.add({
        type: 'success',
        title: nextFavorite ? '已添加到我喜欢' : '已取消喜欢',
      });
    } catch {
      imagesFeed.updateFavorite(image.id, !nextFavorite);
      favoritesFeed.updateFavorite(image.id, !nextFavorite);
    }
  };

  const handleCheckCloudflareUploads = async () => {
    if (checkingCloudflare) return;
    setCheckingCloudflare(true);
    try {
      const result = await uploadMissingFavoriteImagesToCloudflare();
      const { uploaded, queued, active } = result.data;
      const details: string[] = [];
      if (uploaded) details.push(`${uploaded} 张已上传跳过`);
      if (active) details.push(`${active} 张正在上传`);
      if (queued) details.push(`已创建 ${queued} 个上传任务`);
      toast.add({
        type: 'success',
        title: details.length
          ? `检测完成：${details.join('，')}`
          : '检测完成，无需上传',
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setCheckingCloudflare(false);
    }
  };

  const toggleFolder = (folder: ExternalGalleryFolder) => {
    const key = folderKey(folder);
    setSelectedFolders((previous) => {
      if (previous[key]) {
        const next = { ...previous };
        delete next[key];
        return next;
      }
      return { ...previous, [key]: folder };
    });
  };

  const toggleSelectAll = () => {
    setSelectedFolders(
      allSelected
        ? {}
        : Object.fromEntries(
            allFolders.map((folder) => [folderKey(folder), folder])
          )
    );
  };

  const toggleFolders = (folders: ExternalGalleryFolder[]) => {
    setSelectedFolders((previous) => {
      const allGroupSelected =
        folders.length > 0 &&
        folders.every((folder) => Boolean(previous[folderKey(folder)]));
      const next = { ...previous };
      if (allGroupSelected) {
        for (const folder of folders) delete next[folderKey(folder)];
      } else {
        for (const folder of folders) next[folderKey(folder)] = folder;
      }
      return next;
    });
  };

  const handleProviderChange = (value: unknown) => {
    const nextProvider = typeof value === 'string' && value ? value : undefined;
    setProviderFilter(nextProvider);
    setSelectedFolders({});
  };

  const handleDownloadSelected = async () => {
    const started = await startDownload(Object.values(selectedFolders));
    if (started) setSelectedFolders({});
  };

  const handleTagSelected = async () => {
    const started = await startTagging(Object.values(selectedFolders));
    if (started) setSelectedFolders({});
  };

  const handleTrashSelected = async () => {
    const folders = Object.values(selectedFolders);
    if (!folders.length || trashing) return;
    setTrashing(true);
    try {
      const result = await trashExternalGalleryFolders(
        folders.map((folder) => ({
          provider: folder.provider,
          seriesId: folder.seriesId,
        }))
      );
      toast.add({
        type: 'success',
        title: `已将 ${result.data.trashedFolders} 个合集放入废纸篓`,
      });
      setSelectedFolders({});
      setTrashOpen(false);
      activeRefresh();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTrashing(false);
    }
  };

  const renderFeedFooter = (
    hasMore: boolean,
    loadingMore: boolean,
    sentinelRef: Ref<HTMLDivElement>,
    hint: string
  ) =>
    hasMore ? (
      <div ref={sentinelRef} className={styles.loadMoreRow} aria-live="polite">
        {loadingMore ? (
          <span className={styles.loadMoreStatus}>
            <IconLoading spin aria-hidden="true" />
            {hint}
          </span>
        ) : (
          <span className={styles.loadMoreHint}>继续下滑自动加载</span>
        )}
      </div>
    ) : null;

  const description = isImages
    ? `共 ${imagesFeed.total} 张图片，随机展示已缓存且启用的图源图片`
    : isFavorites
      ? `共 ${favoritesFeed.total} 张喜欢的图片`
      : `共 ${albumsFeed.total} 个合集，按日期浏览缓存的相册`;

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <IconGallery size="large" aria-hidden="true" />
          <div>
            <h1>外部图库</h1>
            <p>{description}</p>
          </div>
        </div>
        <Space wrap>
          {!isFavorites ? (
            <Select
              className={styles.providerFilter}
              value={providerFilter ?? ''}
              optionList={providerOptions}
              insetLabel="提供方"
              onChange={handleProviderChange}
            />
          ) : null}
          <RadioGroup
            type="button"
            value={viewMode}
            options={VIEW_OPTIONS}
            aria-label="图库显示方式"
            onChange={(event) =>
              setViewMode(String(event.target.value) as ViewMode)
            }
          />
          {isFolders ? (
            <>
              <Button disabled={!hasFolders} onClick={toggleSelectAll}>
                {allSelected ? '取消全选' : '全选'}
              </Button>
              <Button
                type="primary"
                icon={<IconDownload />}
                loading={startingDownload}
                disabled={selectedCount === 0}
                onClick={() => void handleDownloadSelected()}
              >
                缓存到本地{selectedCount ? ` (${selectedCount})` : ''}
              </Button>
              <Button
                theme="outline"
                type="primary"
                loading={startingTag}
                disabled={selectedCount === 0}
                onClick={() => void handleTagSelected()}
              >
                打标签{selectedCount ? ` (${selectedCount})` : ''}
              </Button>
              <Button
                type="danger"
                loading={trashing}
                disabled={selectedCount === 0}
                onClick={() => setTrashOpen(true)}
              >
                放入废纸篓{selectedCount ? ` (${selectedCount})` : ''}
              </Button>
            </>
          ) : null}
          {isFavorites ? (
            <Button
              icon={<IconCloudUploadStroked />}
              loading={checkingCloudflare}
              onClick={() => void handleCheckCloudflareUploads()}
            >
              一键检测
            </Button>
          ) : null}
          <Button
            icon={<IconRefresh spin={activeLoading} />}
            disabled={activeLoading || activeFeed.loadingMore}
            onClick={() => void activeRefresh()}
          >
            {isImages ? '换一批' : '刷新'}
          </Button>
        </Space>
      </header>

      {activeError && activeItemCount === 0 ? (
        <div className={styles.errorState} role="alert">
          <p>{activeError}</p>
          <Button onClick={() => void activeRefresh()}>重新加载</Button>
        </div>
      ) : null}

      {activeError && activeItemCount > 0 ? (
        <div className={styles.errorBanner} role="alert">
          <span>{activeError}</span>
          <Button
            size="small"
            theme="borderless"
            onClick={() => void activeLoadMore()}
          >
            重试加载
          </Button>
        </div>
      ) : null}

      {activeLoading && activeItemCount === 0 ? (
        <div className={styles.loadingState} aria-label="加载中">
          <IconLoading spin size="large" />
        </div>
      ) : null}

      {!activeLoading && !activeError && activeItemCount === 0 ? (
        <div className={styles.emptyState}>
          <IconGallery size="large" aria-hidden="true" />
          <p>{isFavorites ? '还没有喜欢的图片' : '外部图库还没有缓存内容'}</p>
          <p className={styles.emptyHint}>
            {isFavorites
              ? '在图片模式双击图片，或右键选择“添加到我喜欢”。'
              : '先在图源管理中为提供方缓存数据，即可在这里浏览。'}
          </p>
        </div>
      ) : null}

      {isImageFeed && activeImagesFeed.images.length ? (
        <>
          <GalleryImageGrid
            images={activeImagesFeed.images}
            onToggleFavorite={(image) => void handleToggleFavorite(image)}
            onOpenAlbum={(image) => openAlbum(image.provider, image.seriesId)}
          />
          {isImages
            ? renderFeedFooter(
                imagesFeed.hasMore,
                imagesFeed.loadingMore,
                imageSentinelRef,
                '正在加载更多图片'
              )
            : renderFeedFooter(
                favoritesFeed.hasMore,
                favoritesFeed.loadingMore,
                favoriteSentinelRef,
                '正在加载更多喜欢的图片'
              )}
        </>
      ) : null}

      {isFolders && allFolders.length ? (
        <>
          <div className={styles.albumList}>
            {albumGroups.map((group) => (
              <AlbumSection
                key={group.date}
                group={group}
                selectedFolders={selectedFolders}
                onToggleFolder={toggleFolder}
                onToggleFolders={toggleFolders}
                onOpenFolder={(folder) =>
                  openAlbum(folder.provider, folder.seriesId)
                }
              />
            ))}
          </div>
          {renderFeedFooter(
            albumsFeed.hasMore,
            albumsFeed.loadingMore,
            albumSentinelRef,
            '正在加载更多相册'
          )}
        </>
      ) : null}

      <Modal
        visible={trashOpen}
        title="放入废纸篓"
        centered
        okText="放入废纸篓"
        cancelText="取消"
        confirmLoading={trashing}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setTrashOpen(false)}
        onOk={() => void handleTrashSelected()}
      >
        确定将选中的 {selectedCount}{' '}
        个合集放入废纸篓吗？图片记录仍会保留在数据库中，但不会再出现在随机图片和外部图库中。
      </Modal>
    </main>
  );
}

export default withAuth(ExternalGalleryPage, { permission: 'admin' });
