import { useEffect, useState } from 'react';
import {
  IconArrowLeft,
  IconChevronLeft,
  IconChevronRight,
  IconImage,
  IconLoading,
} from '@douyinfe/semi-icons';
import { Button, Typography } from '@douyinfe/semi-ui';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  getMangaLibraryChapterPageUrl,
  getMangaLibraryChapterPages,
  getMangaPages,
  setMangaLibraryCoverFromChapterPage,
} from '@/services/manga';
import type { MangaProviderKey } from '@/services/manga';

import styles from './index.module.scss';

function MangaPreviewPageContent() {
  const [, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const localChapterId = Number(searchParams.get('localChapterId') ?? '');
  const provider = (searchParams.get('provider')?.trim() ??
    '') as MangaProviderKey;
  const chapterId = searchParams.get('chapterId')?.trim() ?? '';
  const title = searchParams.get('title')?.trim() ?? '漫画预览';
  const fromParam = searchParams.get('from')?.trim() ?? '';
  const backPath = fromParam.startsWith('/manga') ? fromParam : '/manga/local';
  const isLocal = Number.isSafeInteger(localChapterId) && localChapterId > 0;
  const [pageUrls, setPageUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [settingCover, setSettingCover] = useState(false);
  const pageCount = pageUrls.length;

  useEffect(() => {
    if (!isLocal && (!provider || !chapterId)) {
      setLoading(false);
      setError('缺少预览参数');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPageUrls([]);
    const request = isLocal
      ? getMangaLibraryChapterPages(localChapterId, {
          signal: controller.signal,
        }).then((response) => ({
          urls: response.data.pages.map((page) =>
            getMangaLibraryChapterPageUrl(localChapterId, page.index)
          ),
        }))
      : getMangaPages(provider, chapterId, {
          signal: controller.signal,
        }).then((response) => ({
          urls: response.data.pages.map((page) => page.url),
        }));
    void request
      .then((result) => {
        if (controller.signal.aborted) return;
        setPageUrls(result.urls);
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : isLocal
              ? '加载漫画页面失败'
              : '加载在线漫画页面失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [chapterId, isLocal, localChapterId, provider]);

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

  const handleSetCover = async () => {
    if (!isLocal || !pageCount || settingCover) return;
    setSettingCover(true);
    try {
      await setMangaLibraryCoverFromChapterPage(localChapterId, pageIndex + 1);
      toast.add({
        type: 'success',
        title: '已将当前页设为封面并写入 cover.jpg',
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSettingCover(false);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <Button
            icon={<IconArrowLeft />}
            theme="borderless"
            onClick={() => navigate(backPath)}
          >
            返回
          </Button>
          <div>
            <h1>{title}</h1>
            <p>
              {pageCount > 0
                ? `第 ${pageIndex + 1} / ${pageCount} 页`
                : isLocal
                  ? '本地章节预览'
                  : '在线章节预览'}
            </p>
          </div>
        </div>
        {pageCount > 0 ? (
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
            {isLocal ? (
              <Button
                size="small"
                icon={<IconImage />}
                loading={settingCover}
                onClick={() => void handleSetCover()}
              >
                设为封面
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>

      <section className={styles.viewerCard}>
        {loading ? (
          <div className={styles.statusState}>
            <IconLoading spin />
            <span>
              {isLocal ? '正在读取章节页面…' : '正在读取在线章节页面…'}
            </span>
          </div>
        ) : null}
        {error ? <div className={styles.errorState}>{error}</div> : null}
        {!loading && !error && pageCount > 0 ? (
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
        ) : null}
        {!loading && !error && pageCount === 0 ? (
          <div className={styles.statusState}>该章节没有可预览的图片</div>
        ) : null}
      </section>
    </main>
  );
}

export const MangaPreviewPage = withAuth(MangaPreviewPageContent, {
  permission: 'admin',
});

export default MangaPreviewPage;
