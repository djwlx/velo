import {
  IconArrowLeft,
  IconGallery,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { Button, Space, Tag } from '@douyinfe/semi-ui';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import { setExternalGalleryFavorite } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

import { GalleryImageGrid } from '../components/image-grid';
import { useAlbumImages } from '../hooks/useAlbumImages';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import styles from './index.module.scss';

export function ExternalGalleryAlbumPage() {
  const [, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const provider = searchParams.get('provider')?.trim() ?? '';
  const seriesId = searchParams.get('seriesId')?.trim() ?? '';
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

  const handleToggleFavorite = async (image: ExternalGalleryImage) => {
    const nextFavorite = !image.favorite;
    updateFavorite(image.id, nextFavorite);
    try {
      await setExternalGalleryFavorite(image.id, nextFavorite);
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
              <div className={styles.meta}>
                <Tag color="blue">{folder.providerName}</Tag>
                <span>{folder.date}</span>
                <span>{total} 张图片</span>
              </div>
            ) : null}
          </div>
        </div>
        <Space>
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
    </main>
  );
}

export default withAuth(ExternalGalleryAlbumPage, { permission: 'admin' });
