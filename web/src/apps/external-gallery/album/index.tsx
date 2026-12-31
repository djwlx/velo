import { useState } from 'react';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import { trashExternalGalleryFolders } from '@/services/integration';

import {
  FeedEmptyState,
  FeedErrorBanner,
  FeedErrorState,
  FeedFooter,
  FeedLoadingState,
} from '../components/feed-status';
import { GalleryImageGrid } from '../components/image-grid';
import { useFolderTagging } from '../hooks/useFolderTagging';
import { useGalleryFavoriteToggle } from '../hooks/useGalleryFavoriteToggle';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useLocalDownload } from '../hooks/useLocalDownload';
import { AlbumHeader } from './components/album-header';
import { TrashAlbumModal } from './components/trash-album-modal';
import { useAlbumImages } from './hooks/useAlbumImages';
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
  const handleToggleFavorite = useGalleryFavoriteToggle({
    updateFavorite,
  });

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    navigate('/external-gallery/images');
  };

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
      setTrashOpen(false);
      handleBack();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTrashing(false);
    }
  };

  return (
    <main className={styles.page}>
      <AlbumHeader
        folder={folder}
        seriesId={seriesId}
        total={total}
        startingDownload={startingDownload}
        startingTag={startingTag}
        trashing={trashing}
        loading={loading}
        loadingMore={loadingMore}
        onBack={handleBack}
        onDownload={() => void handleDownloadAlbum()}
        onTag={() => void handleTagAlbum()}
        onTrash={() => setTrashOpen(true)}
        onRefresh={() => void refresh()}
      />

      {error && images.length === 0 ? (
        <FeedErrorState error={error} onRetry={() => void refresh()} />
      ) : null}

      {error && images.length > 0 ? (
        <FeedErrorBanner error={error} onRetry={() => void loadMore()} />
      ) : null}

      {loading && images.length === 0 ? <FeedLoadingState /> : null}

      {!loading && !error && images.length === 0 ? (
        <FeedEmptyState title="相册中暂无图片" />
      ) : null}

      {images.length ? (
        <>
          <GalleryImageGrid
            images={images}
            onToggleFavorite={(image) => void handleToggleFavorite(image)}
          />
          <FeedFooter
            hasMore={hasMore}
            loadingMore={loadingMore}
            sentinelRef={sentinelRef}
            hint="正在加载更多相册图片"
          />
        </>
      ) : null}

      <TrashAlbumModal
        visible={trashOpen}
        loading={trashing}
        onCancel={() => setTrashOpen(false)}
        onConfirm={() => void handleTrashAlbum()}
      />
    </main>
  );
}

export default withAuth(ExternalGalleryAlbumPage, { permission: 'admin' });
