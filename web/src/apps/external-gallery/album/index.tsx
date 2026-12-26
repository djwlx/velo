import { useState } from 'react';
import {
  IconArrowLeft,
  IconDownload,
  IconGallery,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { Button, Modal, Space, Tag } from '@douyinfe/semi-ui';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  setExternalGalleryFavorite,
  trashExternalGalleryFolders,
} from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

import { GalleryImageGrid } from '../components/image-grid';
import { notifyGalleryFavoriteChange, requestGalleryRefresh } from '../events';
import { useAlbumImages } from '../hooks/useAlbumImages';
import { useFolderTagging } from '../hooks/useFolderTagging';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useLocalDownload } from '../hooks/useLocalDownload';
import { buildFolderDisplayTags, getAiTagColor } from '../utils';
import styles from './index.module.scss';

export function ExternalGalleryAlbumPage() {
  const [, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const provider = searchParams.get('provider')?.trim() ?? '';
  const seriesId = searchParams.get('seriesId')?.trim() ?? '';
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashing, setTrashing] = useState(false);
  const { starting: startingDownload, startDownload } = useLocalDownload();
  const { starting: startingTag, startTagging } = useFolderTagging();
  const {
    folder,
    images,
    total,
    loading,
    loadingMore,
    error,
    hasMore,
    refresh,
    loadMore,
    updateFavorite,
  } = useAlbumImages(provider, seriesId);

  const sentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: hasMore && !error,
    loading: loading || loadingMore,
    onLoadMore: loadMore,
  });

  const handleDownloadAlbum = async () => {
    if (!folder) return;
    await startDownload([folder]);
  };

  const handleTagAlbum = async () => {
    if (!folder) return;
    await startTagging([folder]);
  };

  const handleTrashAlbum = async () => {
    if (!folder || trashing) return;
    setTrashing(true);
    try {
      const result = await trashExternalGalleryFolders([
        { provider: folder.provider, seriesId: folder.seriesId },
      ]);
      toast.add({
        type: 'success',
        title: `已将 ${result.data.trashedFolders} 个合集放入废纸篓`,
      });
      requestGalleryRefresh();
      setTrashOpen(false);
      navigate('/external-gallery');
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTrashing(false);
    }
  };

  const folderTags = folder ? buildFolderDisplayTags(folder) : [];

  const handleToggleFavorite = async (image: ExternalGalleryImage) => {
    const nextFavorite = !image.favorite;
    updateFavorite(image.id, nextFavorite);
    try {
      const result = await setExternalGalleryFavorite(image.id, nextFavorite);
      if (result.data.cloudflareUrl) {
        updateFavorite(image.id, nextFavorite, result.data.cloudflareUrl);
      }
      notifyGalleryFavoriteChange({
        id: image.id,
        favorite: nextFavorite,
        ...(result.data.cloudflareUrl
          ? { cloudflareUrl: result.data.cloudflareUrl }
          : {}),
      });
      toast.add({
        type: 'success',
        title: nextFavorite ? '已添加到我喜欢' : '已取消喜欢',
      });
    } catch {
      updateFavorite(image.id, !nextFavorite);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <Button
            icon={<IconArrowLeft />}
            theme="borderless"
            onClick={() => navigate('/external-gallery')}
          >
            返回图库
          </Button>
          <div className={styles.titleBlock}>
            <h1>{folder?.title || seriesId || '图库相册'}</h1>
            {folder ? (
              <>
                <div className={styles.meta}>
                  <Tag color="blue">{folder.providerName}</Tag>
                  <span>{folder.date}</span>
                  <span>{total} 张图片</span>
                </div>
                {folderTags.length ? (
                  <div className={styles.tags}>
                    {folderTags.map(({ name, isAi }) => (
                      <Tag
                        key={`${isAi ? 'ai' : 'tag'}-${name}`}
                        size="small"
                        color={isAi ? getAiTagColor(name) : 'white'}
                      >
                        {name}
                      </Tag>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        <Space wrap>
          <Button
            icon={<IconDownload />}
            loading={startingDownload}
            disabled={!folder}
            onClick={() => void handleDownloadAlbum()}
          >
            缓存到本地
          </Button>
          <Button
            theme="outline"
            type="primary"
            loading={startingTag}
            disabled={!folder}
            onClick={() => void handleTagAlbum()}
          >
            打标签
          </Button>
          <Button
            type="danger"
            loading={trashing}
            disabled={!folder}
            onClick={() => setTrashOpen(true)}
          >
            放入废纸篓
          </Button>
          <Button
            icon={<IconRefresh spin={loading} />}
            disabled={loading || loadingMore}
            onClick={() => refresh()}
          >
            刷新
          </Button>
        </Space>
      </header>

      {error && images.length === 0 ? (
        <div className={styles.errorState} role="alert">
          <p>{error}</p>
          <Button onClick={() => refresh()}>重新加载</Button>
        </div>
      ) : null}

      {error && images.length > 0 ? (
        <div className={styles.errorBanner} role="alert">
          <span>{error}</span>
          <Button
            size="small"
            theme="borderless"
            onClick={() => void loadMore()}
          >
            重试加载
          </Button>
        </div>
      ) : null}

      {loading && images.length === 0 ? (
        <div className={styles.loadingState} aria-label="加载中">
          <IconLoading spin size="large" />
        </div>
      ) : null}

      {!loading && !error && images.length === 0 ? (
        <div className={styles.emptyState}>
          <IconGallery size="large" aria-hidden="true" />
          <p>相册中暂无图片</p>
        </div>
      ) : null}

      {images.length ? (
        <>
          <GalleryImageGrid
            images={images}
            onToggleFavorite={(image) => void handleToggleFavorite(image)}
          />
          {hasMore ? (
            <div
              ref={sentinelRef}
              className={styles.loadMoreRow}
              aria-live="polite"
            >
              {loadingMore ? (
                <span className={styles.loadMoreStatus}>
                  <IconLoading spin aria-hidden="true" />
                  正在加载更多相册图片
                </span>
              ) : (
                <span className={styles.loadMoreHint}>继续下滑自动加载</span>
              )}
            </div>
          ) : null}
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
        onOk={() => void handleTrashAlbum()}
      >
        确定将当前合集放入废纸篓吗？图片记录仍会保留在数据库中，但不会再出现在随机图片和外部图库中。
      </Modal>
    </main>
  );
}

export default withAuth(ExternalGalleryAlbumPage, { permission: 'admin' });
