import { useEffect, useState } from 'react';
import {
  IconChevronLeft,
  IconChevronRight,
  IconLoading,
} from '@douyinfe/semi-icons';
import { Button, Modal, Typography } from '@douyinfe/semi-ui';

import {
  getMangaLibraryChapterPageUrl,
  getMangaLibraryChapterPages,
} from '@/services/manga';

import styles from './index.module.scss';

export function MangaPageViewerModal({
  title,
  loading,
  error,
  pageUrls,
  loadingText = '正在读取章节页面…',
  emptyText = '该章节没有可预览的图片',
  onClose,
}: {
  title: string;
  loading: boolean;
  error: string | null;
  pageUrls: string[];
  loadingText?: string;
  emptyText?: string;
  onClose: () => void;
}) {
  const [pageIndex, setPageIndex] = useState(0);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const pageCount = pageUrls.length;

  useEffect(() => {
    setPageIndex(0);
  }, [title]);

  useEffect(() => {
    if (!pageCount) return;
    setPageIndex((index) => Math.min(index, pageCount - 1));
  }, [pageCount]);

  useEffect(() => {
    if (!pageCount) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        setPageIndex((index) => Math.max(0, index - 1));
      } else if (event.key === 'ArrowRight') {
        setPageIndex((index) => Math.min(pageCount - 1, index + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pageCount]);

  useEffect(() => {
    if (!pageCount) return;
    setImageLoading(true);
    setImageError(false);
  }, [pageIndex, pageCount, pageUrls]);

  const currentUrl = pageCount > 0 ? pageUrls[pageIndex] : undefined;

  return (
    <Modal
      visible
      centered
      width="min(96vw, 1100px)"
      title={
        pageCount > 0
          ? `${title} · 第 ${pageIndex + 1} / ${pageCount} 页`
          : title
      }
      footer={null}
      className={styles.modal}
      onCancel={onClose}
    >
      <div className={styles.body}>
        {loading ? (
          <div className={styles.loadingState}>
            <IconLoading spin />
            <span>{loadingText}</span>
          </div>
        ) : null}
        {error ? <div className={styles.errorState}>{error}</div> : null}
        {!loading && !error && pageCount > 0 ? (
          <div className={styles.viewer}>
            <div className={styles.controls}>
              <Button
                size="small"
                icon={<IconChevronLeft />}
                disabled={pageIndex <= 0}
                onClick={() => setPageIndex((index) => Math.max(0, index - 1))}
              >
                上一页
              </Button>
              <Typography.Text type="tertiary" size="small">
                第 {pageIndex + 1} / {pageCount} 页
              </Typography.Text>
              <Button
                size="small"
                icon={<IconChevronRight />}
                iconPosition="right"
                disabled={pageIndex >= pageCount - 1}
                onClick={() =>
                  setPageIndex((index) => Math.min(pageCount - 1, index + 1))
                }
              >
                下一页
              </Button>
            </div>
            <div className={styles.pageArea}>
              {currentUrl ? (
                <img
                  key={currentUrl}
                  src={currentUrl}
                  alt={`第 ${pageIndex + 1} 页`}
                  className={styles.pageImage}
                  draggable={false}
                  onLoad={() => setImageLoading(false)}
                  onError={() => {
                    setImageLoading(false);
                    setImageError(true);
                  }}
                />
              ) : null}
              {imageLoading ? (
                <div className={styles.pageStatus}>
                  <IconLoading spin />
                  <span>正在加载页面…</span>
                </div>
              ) : null}
              {imageError ? (
                <div className={styles.pageStatus}>页面加载失败</div>
              ) : null}
            </div>
          </div>
        ) : null}
        {!loading && !error && pageCount === 0 ? (
          <div className={styles.loadingState}>{emptyText}</div>
        ) : null}
      </div>
    </Modal>
  );
}

export function MangaPreviewModal({
  chapterId,
  title,
  onClose,
}: {
  chapterId: number;
  title: string;
  onClose: () => void;
}) {
  const [pageUrls, setPageUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPageUrls([]);
    void getMangaLibraryChapterPages(chapterId, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setPageUrls(
          response.data.pages.map((page) =>
            getMangaLibraryChapterPageUrl(chapterId, page.index)
          )
        );
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载漫画页面失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [chapterId]);

  return (
    <MangaPageViewerModal
      title={title}
      loading={loading}
      error={error}
      pageUrls={pageUrls}
      onClose={onClose}
    />
  );
}
