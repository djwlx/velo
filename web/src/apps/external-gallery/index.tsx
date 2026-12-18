import { useCallback, useEffect, useState } from 'react';
import { IconCalendar, IconGallery, IconLoading, IconRefresh } from '@douyinfe/semi-icons';
import { Button, Image, Modal, RadioGroup, Space, Tag } from '@douyinfe/semi-ui';

import {
  getExternalGallery,
  getExternalGalleryDate,
  getExternalGalleryFolder,
  getExternalGalleryImageUrl,
} from '@/services/integration';
import type {
  ExternalGalleryDateGroup,
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

import styles from './index.module.scss';

type ViewMode = 'images' | 'folders';

const GALLERY_PAGE_SIZE = 20;
const DATE_IMAGE_PAGE_SIZE = 12;

const VIEW_OPTIONS = [
  { label: '相册视图', value: 'images' },
  { label: '文件夹视图', value: 'folders' },
];

const dateHeadingFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'short',
});

function formatDateHeading(date: string): string {
  const parts = date.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return date;
  return dateHeadingFormatter.format(new Date(parts[0] as number, (parts[1] as number) - 1, parts[2]));
}

export function ExternalGalleryPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('images');
  const [groups, setGroups] = useState<ExternalGalleryDateGroup[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [folderTarget, setFolderTarget] = useState<ExternalGalleryFolder | null>(null);
  const [folderImages, setFolderImages] = useState<ExternalGalleryImage[]>([]);
  const [folderLoading, setFolderLoading] = useState(false);

  const [expandedDates, setExpandedDates] = useState<
    Record<
      string,
      { images: ExternalGalleryImage[]; page: number; total: number; loading: boolean }
    >
  >({});

  const loadGallery = useCallback(
    async (nextPage: number, append: boolean, signal?: AbortSignal) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const result = await getExternalGallery({
          page: nextPage,
          pageSize: GALLERY_PAGE_SIZE,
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
        setError(loadError instanceof Error ? loadError.message : '加载外部图库失败');
      } finally {
        if (!signal?.aborted) {
          if (append) setLoadingMore(false);
          else setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadGallery(1, false, controller.signal);
    return () => controller.abort();
  }, [loadGallery]);

  const openFolder = async (folder: ExternalGalleryFolder) => {
    setFolderTarget(folder);
    setFolderImages([]);
    setFolderLoading(true);
    try {
      const result = await getExternalGalleryFolder(folder.provider, folder.seriesId);
      setFolderTarget(result.data.folder);
      setFolderImages(result.data.images);
    } catch {
      setFolderTarget(null);
      setFolderImages([]);
    } finally {
      setFolderLoading(false);
    }
  };

  const expandDateAlbum = async (group: ExternalGalleryDateGroup) => {
    const current = expandedDates[group.date];
    if (current?.loading) return;

    const existingImages = current?.images ?? group.previewImages;
    const loadedPage = current?.page ?? 1;
    const total = current?.total ?? group.imageCount;
    if (existingImages.length >= total) return;

    setExpandedDates((previous) => ({
      ...previous,
      [group.date]: {
        images: existingImages,
        page: loadedPage,
        total,
        loading: true,
      },
    }));
    try {
      const result = await getExternalGalleryDate(group.date, {
        page: loadedPage + 1,
        pageSize: DATE_IMAGE_PAGE_SIZE,
      });
      setExpandedDates((previous) => {
        const latest = previous[group.date] ?? {
          images: existingImages,
          page: loadedPage,
          total,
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
  };

  const renderImageGrid = (images: ExternalGalleryImage[]) => {
    const urls = images.map((image) => getExternalGalleryImageUrl(image.id));
    return (
      <div className={styles.imageGrid}>
        {images.map((image, index) => (
          <Image
            key={image.id}
            src={urls[index] as string}
            alt={image.title || `图片 ${image.position + 1}`}
            className={styles.thumb}
            imgCls={styles.thumbImg}
            loading="lazy"
            preview={{ src: urls, currentIndex: index }}
          />
        ))}
      </div>
    );
  };

  const renderDateSection = (group: ExternalGalleryDateGroup) => {
    const expanded = expandedDates[group.date];
    const images = expanded?.images ?? group.previewImages;
    const totalImages = expanded?.total ?? group.imageCount;
    const hasMoreImages = viewMode === 'images' && images.length < totalImages;

    return (
    <section
      key={group.date}
      className={styles.dateSection}
      aria-labelledby={`gallery-date-${group.date}`}
    >
      <header className={styles.dateHeader}>
        <div className={styles.dateTitle}>
          <IconCalendar aria-hidden="true" />
          <h2 id={`gallery-date-${group.date}`}>{formatDateHeading(group.date)}</h2>
          <span className={styles.dateRaw}>{group.date}</span>
        </div>
        <div className={styles.dateMeta}>
          <Tag color="blue">{totalImages} 张图片</Tag>
          <Tag>{group.seriesCount} 个合集</Tag>
        </div>
      </header>

      {viewMode === 'images' ? (
        <>
          {images.length ? (
            renderImageGrid(images)
          ) : (
            <p className={styles.emptyHint}>暂无图片</p>
          )}
          {hasMoreImages ? (
            <div className={styles.loadMoreRow}>
              <Button
                theme="borderless"
                type="primary"
                loading={expanded?.loading}
                onClick={() => void expandDateAlbum(group)}
              >
                查看更多
              </Button>
            </div>
          ) : null}
        </>
      ) : group.folders.length ? (
        <div className={styles.folderGrid}>
          {group.folders.map((folder) => (
            <button
              type="button"
              key={`${folder.provider}:${folder.seriesId}`}
              className={styles.folderCard}
              aria-label={`打开文件夹 ${folder.title || folder.seriesId}`}
              onClick={() => void openFolder(folder)}
            >
              <div className={styles.folderCover}>
                <img
                  src={getExternalGalleryImageUrl(folder.coverImageId)}
                  alt=""
                  loading="lazy"
                  className={styles.folderCoverImage}
                />
                <span className={styles.folderCount}>{folder.imageCount} 张</span>
              </div>
              <div className={styles.folderInfo}>
                <span className={styles.folderTitle}>
                  {folder.title || folder.seriesId}
                </span>
                <div className={styles.folderMeta}>
                  <Tag size="small">{folder.providerName}</Tag>
                  <span className={styles.folderSeries}>{folder.seriesId}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <p className={styles.emptyHint}>暂无文件夹</p>
      )}
    </section>
    );
  };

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
          <RadioGroup
            type="button"
            value={viewMode}
            options={VIEW_OPTIONS}
            aria-label="图库显示方式"
            onChange={(event) => setViewMode(String(event.target.value) as ViewMode)}
          />
          <Button
            icon={<IconRefresh spin={loading} />}
            disabled={loading}
            onClick={() => void loadGallery(1, false)}
          >
            刷新
          </Button>
        </Space>
      </header>

      {error ? (
        <div className={styles.errorState} role="alert">
          <p>{error}</p>
          <Button onClick={() => void loadGallery(1, false)}>重新加载</Button>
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
          <p className={styles.emptyHint}>先在仪表盘中为提供方缓存数据，即可在这里浏览。</p>
        </div>
      ) : null}

      <div className={styles.dateList}>
        {groups.map(renderDateSection)}
      </div>

      {groups.length > 0 && groups.length < total ? (
        <div className={styles.loadMoreRow}>
          <Button loading={loadingMore} onClick={() => void loadGallery(page + 1, true)}>
            加载更多
          </Button>
        </div>
      ) : null}

      <Modal
        visible={folderTarget !== null}
        title={folderTarget ? folderTarget.title || folderTarget.seriesId : '图库文件夹'}
        centered
        width={960}
        footer={null}
        onCancel={() => setFolderTarget(null)}
      >
        {folderLoading ? (
          <div className={styles.modalLoading} aria-label="加载文件夹中">
            <IconLoading spin size="large" />
          </div>
        ) : (
          <div className={styles.modalContent}>
            {folderTarget ? (
              <div className={styles.modalMeta}>
                <Tag color="blue">{folderTarget.providerName}</Tag>
                <span>{folderTarget.date}</span>
                <span>{folderTarget.imageCount} 张图片</span>
              </div>
            ) : null}
            {folderImages.length ? (
              renderImageGrid(folderImages)
            ) : (
              <p className={styles.emptyHint}>暂无图片</p>
            )}
          </div>
        )}
      </Modal>

    </main>
  );
}

export default ExternalGalleryPage;
