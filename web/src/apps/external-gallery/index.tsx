import { useEffect, useRef, useState } from 'react';
import {
  IconDownload,
  IconGallery,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import {
  Button,
  List,
  Modal,
  RadioGroup,
  Select,
  Space,
} from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  getExternalGalleryFolder,
  trashExternalGalleryFolders,
} from '@/services/integration';
import type {
  ExternalGalleryDateGroup,
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

import { DownloadProgress } from './components/download-progress';
import { FolderModal } from './components/folder-modal';
import { GalleryTimeline } from './components/timeline';
import { GalleryDateSection } from './components/date-section';
import { TagProgress } from './components/tag-progress';
import { useExternalGallery } from './hooks/useExternalGallery';
import { useFolderTagging } from './hooks/useFolderTagging';
import { useGalleryProviders } from './hooks/useGalleryProviders';
import { useLocalDownload } from './hooks/useLocalDownload';
import { folderKey, VIEW_OPTIONS } from './utils';
import type { ViewMode } from './utils';
import styles from './index.module.scss';

export function ExternalGalleryPage() {
  const [providerFilter, setProviderFilter] = useState<string | undefined>();
  const [viewMode, setViewMode] = useState<ViewMode>('images');
  const [selectedFolders, setSelectedFolders] = useState<
    Record<string, ExternalGalleryFolder>
  >({});
  const [folderTarget, setFolderTarget] =
    useState<ExternalGalleryFolder | null>(null);
  const [folderImages, setFolderImages] = useState<ExternalGalleryImage[]>([]);
  const [folderLoading, setFolderLoading] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashing, setTrashing] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const lastTagFinishedAtRef = useRef<number | null>(null);

  const {
    groups,
    total,
    loading,
    loadingMore,
    error,
    expandedDates,
    expandedFolders,
    refresh,
    loadMore,
    expandDate,
    expandFolders,
  } = useExternalGallery(providerFilter);
  const providers = useGalleryProviders();
  const {
    job: downloadJob,
    starting: startingDownload,
    startDownload,
  } = useLocalDownload();
  const {
    job: tagJob,
    starting: startingTag,
    startTagging,
  } = useFolderTagging();
  const providerOptions = [
    { label: '全部提供方', value: '' },
    ...providers.map((provider) => ({
      label: provider.providerName,
      value: provider.provider,
    })),
  ];

  const allFolders = groups.flatMap(
    (group) => expandedFolders[group.date]?.folders ?? group.folders
  );
  const hasFolders = allFolders.length > 0;
  const hasMoreDates = groups.length > 0 && groups.length < total;
  const allSelected =
    hasFolders &&
    allFolders.every((folder) => Boolean(selectedFolders[folderKey(folder)]));
  const selectedCount = Object.keys(selectedFolders).length;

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

  const toggleDateFolders = (folders: ExternalGalleryFolder[]) => {
    setSelectedFolders((previous) => {
      const allDateSelected =
        folders.length > 0 &&
        folders.every((folder) => Boolean(previous[folderKey(folder)]));
      const next = { ...previous };
      if (allDateSelected) {
        for (const folder of folders) delete next[folderKey(folder)];
      } else {
        for (const folder of folders) next[folderKey(folder)] = folder;
      }
      return next;
    });
  };

  const openFolder = async (folder: ExternalGalleryFolder) => {
    setFolderTarget(folder);
    setFolderImages([]);
    setFolderLoading(true);
    try {
      const result = await getExternalGalleryFolder(
        folder.provider,
        folder.seriesId
      );
      setFolderTarget(result.data.folder);
      setFolderImages(result.data.images);
    } catch {
      setFolderTarget(null);
      setFolderImages([]);
    } finally {
      setFolderLoading(false);
    }
  };

  const handleProviderChange = (value: unknown) => {
    const nextProvider = typeof value === 'string' && value ? value : undefined;
    setProviderFilter(nextProvider);
    setSelectedFolders({});
    setFolderTarget(null);
    setFolderImages([]);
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
      await refresh();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setTrashing(false);
    }
  };

  useEffect(() => {
    if (!tagJob || tagJob.state === 'running') return;
    const finishedAt = tagJob.finishedAt ?? null;
    if (finishedAt === null || finishedAt === lastTagFinishedAtRef.current) {
      return;
    }
    lastTagFinishedAtRef.current = finishedAt;
    void refresh();
  }, [refresh, tagJob]);

  useEffect(() => {
    if (!hasMoreDates || loading || loadingMore) return;
    const target = loadMoreRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const scrollRoot = target.closest('[data-scroll-root]');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      {
        root: scrollRoot instanceof HTMLElement ? scrollRoot : null,
        rootMargin: '400px 0px',
        threshold: 0,
      }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMoreDates, loadMore, loading, loadingMore]);

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <IconGallery size="large" aria-hidden="true" />
          <div>
            <h1>外部图库</h1>
            <p>共 {total} 个日期，按日期浏览缓存的图片与合集文件夹</p>
          </div>
        </div>
        <Space wrap>
          <Select
            className={styles.providerFilter}
            value={providerFilter ?? ''}
            optionList={providerOptions}
            insetLabel="提供方"
            onChange={handleProviderChange}
          />
          <RadioGroup
            type="button"
            value={viewMode}
            options={VIEW_OPTIONS}
            aria-label="图库显示方式"
            onChange={(event) =>
              setViewMode(String(event.target.value) as ViewMode)
            }
          />
          {viewMode === 'folders' ? (
            <>
              <Button disabled={!hasFolders} onClick={toggleSelectAll}>
                {allSelected ? '取消全选' : '全选'}
              </Button>
              <Button
                type="primary"
                icon={<IconDownload />}
                loading={startingDownload}
                disabled={
                  selectedCount === 0 || downloadJob?.state === 'running'
                }
                onClick={() => void handleDownloadSelected()}
              >
                缓存到本地{selectedCount ? ` (${selectedCount})` : ''}
              </Button>
              <Button
                theme="outline"
                type="primary"
                loading={startingTag}
                disabled={selectedCount === 0 || tagJob?.state === 'running'}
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
          <Button
            icon={<IconRefresh spin={loading} />}
            disabled={loading}
            onClick={() => void refresh()}
          >
            刷新
          </Button>
        </Space>
      </header>

      {downloadJob ? <DownloadProgress job={downloadJob} /> : null}
      {tagJob ? <TagProgress job={tagJob} /> : null}

      {error ? (
        <div className={styles.errorState} role="alert">
          <p>{error}</p>
          <Button onClick={() => void refresh()}>重新加载</Button>
        </div>
      ) : null}

      {loading && !groups.length ? (
        <div className={styles.loadingState} aria-label="加载中">
          <IconLoading spin size="large" />
        </div>
      ) : null}

      {!loading && !error && !groups.length ? (
        <div className={styles.emptyState}>
          <IconGallery size="large" aria-hidden="true" />
          <p>外部图库还没有缓存内容</p>
          <p className={styles.emptyHint}>
            先在图源管理中为提供方缓存数据，即可在这里浏览。
          </p>
        </div>
      ) : null}

      <List<ExternalGalleryDateGroup>
        className={styles.dateList}
        dataSource={groups}
        split={false}
        bordered={false}
        renderItem={(group) => (
          <List.Item className={styles.dateListItem}>
            <GalleryDateSection
              group={group}
              viewMode={viewMode}
              expanded={expandedDates[group.date]}
              expandedFolders={expandedFolders[group.date]}
              selectedFolders={selectedFolders}
              onExpand={(target) => void expandDate(target)}
              onExpandFolders={(target) => void expandFolders(target)}
              onToggleFolder={toggleFolder}
              onToggleDateFolders={toggleDateFolders}
              onOpenFolder={(folder) => void openFolder(folder)}
            />
          </List.Item>
        )}
        loadMore={
          hasMoreDates ? (
            <div
              ref={loadMoreRef}
              className={styles.loadMoreRow}
              aria-live="polite"
            >
              {loadingMore ? (
                <span className={styles.loadMoreStatus}>
                  <IconLoading spin aria-hidden="true" />
                  正在加载更多日期
                </span>
              ) : (
                <span className={styles.loadMoreHint}>
                  继续下滑加载更多日期
                </span>
              )}
            </div>
          ) : null
        }
      />

      <GalleryTimeline groups={groups} />

      <FolderModal
        target={folderTarget}
        images={folderImages}
        loading={folderLoading}
        onClose={() => setFolderTarget(null)}
      />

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
