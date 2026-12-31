import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowLeft,
  IconDownload,
  IconEyeOpened,
  IconLoading,
  IconSync,
} from '@douyinfe/semi-icons';
import { Button, Space, Tag, Typography } from '@douyinfe/semi-ui';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  addMangaFollow,
  getMangaChapters,
  getMangaSeries,
} from '@/services/manga';
import type {
  MangaChapter,
  MangaProviderKey,
  MangaSeries,
} from '@/services/manga';

import styles from './index.module.scss';

function OnlineSeriesPageContent() {
  const [, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const provider = (searchParams.get('provider')?.trim() ??
    '') as MangaProviderKey;
  const seriesId = searchParams.get('id')?.trim() ?? '';
  const fallbackTitle = searchParams.get('title')?.trim() ?? '';
  const providerName = searchParams.get('providerName')?.trim() ?? '';
  const autoPreview = searchParams.get('autoPreview') === '1';
  const [series, setSeries] = useState<MangaSeries | null>(null);
  const [chapters, setChapters] = useState<MangaChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [following, setFollowing] = useState(false);
  const autoPreviewOpenedRef = useRef(false);

  const seriesPagePath = useMemo(
    () =>
      `/manga/online-series?${new URLSearchParams({
        provider,
        id: seriesId,
        title: fallbackTitle,
        providerName,
      }).toString()}`,
    [fallbackTitle, provider, providerName, seriesId]
  );

  useEffect(() => {
    if (!provider || !seriesId) {
      setLoading(false);
      setError('缺少在线漫画参数');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getMangaSeries(provider, seriesId, { signal: controller.signal }),
      getMangaChapters(provider, seriesId, { signal: controller.signal }),
    ])
      .then(([seriesResponse, chaptersResponse]) => {
        if (controller.signal.aborted) return;
        setSeries(seriesResponse.data);
        setChapters(chaptersResponse.data.chapters);
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载系列详情失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [provider, seriesId, reloadKey]);

  useEffect(() => {
    if (autoPreviewOpenedRef.current || loading || error || !chapters.length) {
      return;
    }
    if (!autoPreview) return;
    autoPreviewOpenedRef.current = true;
    const first = chapters[0]!;
    const params = new URLSearchParams({
      provider,
      chapterId: first.id,
      title: first.title,
      from: seriesPagePath,
    });
    navigate(`/manga/preview?${params.toString()}`);
  }, [
    autoPreview,
    chapters,
    error,
    loading,
    navigate,
    provider,
    seriesPagePath,
  ]);

  const detail = series;
  const title = detail?.title || fallbackTitle || seriesId;
  const displayProviderName = providerName || provider;
  const counts = [
    detail?.bookCount !== undefined ? `${detail.bookCount} 本` : '',
    detail?.pageCount !== undefined ? `${detail.pageCount} 页` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const handlePreviewChapter = (chapter: MangaChapter) => {
    const params = new URLSearchParams({
      provider,
      chapterId: chapter.id,
      title: chapter.title,
      from: seriesPagePath,
    });
    navigate(`/manga/preview?${params.toString()}`);
  };

  const handleDownload = () => {
    const params = new URLSearchParams({
      provider,
      providerName: displayProviderName,
      seriesId,
      title,
    });
    navigate(`/manga/download?${params.toString()}`);
  };

  const handleFollow = async () => {
    if (following || !provider || !seriesId) return;
    setFollowing(true);
    try {
      await addMangaFollow({ provider, seriesId });
      toast.add({ type: 'success', title: `已加入追更：${title}` });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setFollowing(false);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <Button
            icon={<IconArrowLeft />}
            theme="borderless"
            onClick={() => navigate('/manga/search')}
          >
            返回搜索
          </Button>
          <div>
            <h1>{title}</h1>
            <p>查看该在线系列的全部书籍，可加入追更或直接下载</p>
          </div>
        </div>
        <Space wrap>
          <Button
            icon={<IconSync />}
            loading={following}
            onClick={() => void handleFollow()}
          >
            追更
          </Button>
          <Button
            theme="solid"
            type="primary"
            icon={<IconDownload />}
            onClick={handleDownload}
          >
            下载全部
          </Button>
        </Space>
      </header>

      <section className={styles.card}>
        <div className={styles.summary}>
          <div className={styles.meta}>
            <Tag color="blue">{displayProviderName}</Tag>
            {detail?.author ? (
              <Typography.Text
                type="tertiary"
                size="small"
                ellipsis={{ showTooltip: true }}
              >
                {detail.author}
              </Typography.Text>
            ) : null}
            {counts ? (
              <Typography.Text type="tertiary" size="small">
                {counts}
              </Typography.Text>
            ) : null}
          </div>
          {detail?.description ? (
            <Typography.Paragraph
              type="tertiary"
              size="small"
              ellipsis={{ rows: 4, expandable: true, collapsible: true }}
            >
              {detail.description}
            </Typography.Paragraph>
          ) : null}
          {detail?.tags.length ? (
            <div className={styles.tags}>
              {detail.tags.map((tag) => (
                <Tag key={tag} size="small" color="white">
                  {tag}
                </Tag>
              ))}
            </div>
          ) : null}
        </div>

        {loading ? (
          <div className={styles.status}>
            <IconLoading spin />
            <span>正在加载全部书籍…</span>
          </div>
        ) : null}
        {error ? (
          <div className={styles.status}>
            <Typography.Text type="danger" size="small">
              {error}
            </Typography.Text>
            <Button
              size="small"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              重新加载
            </Button>
          </div>
        ) : null}
        {!loading && !error ? (
          <>
            <Typography.Text strong size="small">
              共 {chapters.length} 本
            </Typography.Text>
            <div className={styles.chapterList}>
              {chapters.map((chapter) => (
                <div
                  key={`${chapter.id}-${chapter.index}`}
                  className={styles.chapterRow}
                >
                  <span className={styles.chapterIndex}>{chapter.index}</span>
                  <div className={styles.chapterText}>
                    <Typography.Text
                      ellipsis={{ showTooltip: true }}
                      className={styles.chapterTitle}
                    >
                      {chapter.title}
                    </Typography.Text>
                    {chapter.pageCount !== undefined ? (
                      <Typography.Text type="tertiary" size="small">
                        {chapter.pageCount} 页
                      </Typography.Text>
                    ) : null}
                  </div>
                  <Button
                    size="small"
                    theme="borderless"
                    icon={<IconEyeOpened />}
                    onClick={() => handlePreviewChapter(chapter)}
                  >
                    预览
                  </Button>
                </div>
              ))}
              {chapters.length === 0 ? (
                <div className={styles.status}>该系列暂无书籍</div>
              ) : null}
            </div>
          </>
        ) : null}
      </section>
    </main>
  );
}

export const OnlineSeriesPage = withAuth(OnlineSeriesPageContent, {
  permission: 'admin',
});

export default OnlineSeriesPage;
