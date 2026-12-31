import { useState } from 'react';
import { Card } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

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
import { useFolderTagging } from '../hooks/useFolderTagging';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useLocalDownload } from '../hooks/useLocalDownload';
import { buildAlbumPath, groupFoldersByDate, VIEW_LABELS } from '../utils';
import { AlbumSection } from './components/album-section';
import { FolderActions } from './components/folder-actions';
import { TrashFoldersModal } from './components/trash-folders-modal';
import { useFolderSelection } from './hooks/useFolderSelection';
import { useGalleryAlbums } from './hooks/useGalleryAlbums';
import styles from './index.module.scss';

function GalleryFoldersPage() {
  const [, navigate] = useLocation();
  const [providerFilter, setProviderFilter] = useState<string | undefined>();
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashing, setTrashing] = useState(false);
  const albums = useGalleryAlbums(providerFilter);
  const selection = useFolderSelection(albums.folders);
  const { starting: startingDownload, startDownload } = useLocalDownload();
  const { starting: startingTag, startTagging } = useFolderTagging();

  const selectedFolders = Object.values(selection.selectedFolders);
  const groups = groupFoldersByDate(albums.folders);

  const sentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: albums.hasMore && !albums.error,
    loading: albums.loading || albums.loadingMore,
    onLoadMore: albums.loadMore,
  });

  const handleOpenFolder = (folder: { provider: string; seriesId: string }) => {
    navigate(buildAlbumPath(folder.provider, folder.seriesId));
  };

  const handleDownloadSelected = async () => {
    await startDownload(selectedFolders);
  };

  const handleTagSelected = async () => {
    await startTagging(selectedFolders);
  };

  const handleTrashSelected = async () => {
    if (!selectedFolders.length || trashing) return;
    setTrashing(true);
    try {
      const result = await trashExternalGalleryFolders(
        selectedFolders.map((folder) => ({
          provider: folder.provider,
          seriesId: folder.seriesId,
        }))
      );
      toast.add({
        type: 'success',
        title: `已将 ${result.data.trashedFolders} 个合集放入废纸篓`,
      });
      setTrashOpen(false);
      selection.clearSelection();
      albums.refresh();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTrashing(false);
    }
  };

  return (
    <Card
      bordered={false}
      title={VIEW_LABELS.folders}
      headerExtraContent={
        <FolderActions
          providerFilter={providerFilter}
          onProviderChange={setProviderFilter}
          hasFolders={selection.hasFolders}
          allSelected={selection.allSelected}
          onToggleSelectAll={selection.toggleSelectAll}
          selectedCount={selection.selectedCount}
          startingDownload={startingDownload}
          onDownloadSelected={() => void handleDownloadSelected()}
          startingTag={startingTag}
          onTagSelected={() => void handleTagSelected()}
          trashing={trashing}
          onTrashSelected={() => setTrashOpen(true)}
          loading={albums.loading}
          loadingMore={albums.loadingMore}
          onRefresh={albums.refresh}
        />
      }
    >
      {albums.error && albums.folders.length === 0 ? (
        <FeedErrorState error={albums.error} onRetry={albums.refresh} />
      ) : null}

      {albums.error && albums.folders.length > 0 ? (
        <FeedErrorBanner error={albums.error} onRetry={albums.loadMore} />
      ) : null}

      {albums.loading && albums.folders.length === 0 ? (
        <FeedLoadingState />
      ) : null}

      {!albums.loading && !albums.error && albums.folders.length === 0 ? (
        <FeedEmptyState
          title="外部图库还没有相册"
          hint="先在图源管理中缓存合集数据，即可在这里按日期浏览。"
        />
      ) : null}

      {groups.length > 0 ? (
        <div className={styles.albumList}>
          {groups.map((group) => (
            <AlbumSection
              key={group.date}
              group={group}
              selectedFolders={selection.selectedFolders}
              onToggleFolder={selection.toggleFolder}
              onToggleFolders={selection.toggleFolders}
              onOpenFolder={handleOpenFolder}
            />
          ))}
        </div>
      ) : null}

      <FeedFooter
        hasMore={albums.hasMore}
        loadingMore={albums.loadingMore}
        sentinelRef={sentinelRef}
        hint="正在加载更多相册"
      />

      <TrashFoldersModal
        visible={trashOpen}
        selectedCount={selection.selectedCount}
        loading={trashing}
        onCancel={() => {
          if (!trashing) setTrashOpen(false);
        }}
        onConfirm={() => void handleTrashSelected()}
      />
    </Card>
  );
}

export default withAuth(GalleryFoldersPage, { permission: 'admin' });
