import { useMemo, useState } from 'react';
import { Card, Typography } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { withAuth } from '@/components/permission';
import { Stack } from '@/components/stack';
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

  const feed = useGalleryAlbums(providerFilter);
  const selection = useFolderSelection(feed.folders);
  const { starting: startingDownload, startDownload } = useLocalDownload();
  const { starting: startingTag, startTagging } = useFolderTagging();

  const albumGroups = useMemo(
    () => groupFoldersByDate(feed.folders),
    [feed.folders]
  );

  const sentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: feed.hasMore && !feed.error,
    loading: feed.loading || feed.loadingMore,
    onLoadMore: feed.loadMore,
  });

  const handleProviderChange = (nextProvider?: string) => {
    setProviderFilter(nextProvider);
    selection.clearSelection();
  };

  const handleDownloadSelected = async () => {
    const started = await startDownload(
      Object.values(selection.selectedFolders)
    );
    if (started) selection.clearSelection();
  };

  const handleTagSelected = async () => {
    const started = await startTagging(
      Object.values(selection.selectedFolders)
    );
    if (started) selection.clearSelection();
  };

  const handleTrashSelected = async () => {
    const folders = Object.values(selection.selectedFolders);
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
      selection.clearSelection();
      setTrashOpen(false);
      void feed.refresh();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTrashing(false);
    }
  };

  const itemCount = feed.folders.length;

  return (
    <Card
      bordered={false}
      title={VIEW_LABELS.folders}
      headerExtraContent={
        <FolderActions
          providerFilter={providerFilter}
          onProviderChange={handleProviderChange}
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
          loading={feed.loading}
          loadingMore={feed.loadingMore}
          onRefresh={() => void feed.refresh()}
        />
      }
    >
      <Stack spacing={16}>
        <Typography.Text type="tertiary">
          共 {feed.total} 个合集，按日期浏览缓存的相册
        </Typography.Text>

        {feed.error && itemCount === 0 ? (
          <FeedErrorState
            error={feed.error}
            onRetry={() => void feed.refresh()}
          />
        ) : null}

        {feed.error && itemCount > 0 ? (
          <FeedErrorBanner
            error={feed.error}
            onRetry={() => void feed.loadMore()}
          />
        ) : null}

        {feed.loading && itemCount === 0 ? <FeedLoadingState /> : null}

        {!feed.loading && !feed.error && itemCount === 0 ? (
          <FeedEmptyState
            title="外部图库还没有缓存内容"
            hint="先在图源管理中为提供方缓存数据，即可在这里浏览。"
          />
        ) : null}

        {itemCount ? (
          <>
            <div className={styles.albumList}>
              {albumGroups.map((group) => (
                <AlbumSection
                  key={group.date}
                  group={group}
                  selectedFolders={selection.selectedFolders}
                  onToggleFolder={selection.toggleFolder}
                  onToggleFolders={selection.toggleFolders}
                  onOpenFolder={(folder) =>
                    navigate(buildAlbumPath(folder.provider, folder.seriesId))
                  }
                />
              ))}
            </div>
            <FeedFooter
              hasMore={feed.hasMore}
              loadingMore={feed.loadingMore}
              sentinelRef={sentinelRef}
              hint="正在加载更多相册"
            />
          </>
        ) : null}

        <TrashFoldersModal
          visible={trashOpen}
          selectedCount={selection.selectedCount}
          loading={trashing}
          onCancel={() => setTrashOpen(false)}
          onConfirm={() => void handleTrashSelected()}
        />
      </Stack>
    </Card>
  );
}

export default withAuth(GalleryFoldersPage, { permission: 'admin' });
