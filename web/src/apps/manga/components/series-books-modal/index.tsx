import { useEffect, useRef, useState } from 'react';
import { IconDownload, IconEyeOpened, IconLoading } from '@douyinfe/semi-icons';
import { Button, Modal, Tag, Typography } from '@douyinfe/semi-ui';

import { getMangaChapters, getMangaSeries } from '@/services/manga';
import type { MangaChapter, MangaSeries } from '@/services/manga';

import type { MangaSearchItem } from '../../hooks/useMangaSearch';
import { OnlineMangaPreviewModal } from '../online-preview-modal';
import styles from './index.module.scss';

export function SeriesBooksModal({
  item,
  autoPreviewFirst = false,
  onClose,
  onDownload,
}: {
  item: MangaSearchItem;
  autoPreviewFirst?: boolean;
  onClose: () => void;
  onDownload: (item: MangaSearchItem) => void;
}) {
  const [series, setSeries] = useState<MangaSeries | null>(null);
  const [chapters, setChapters] = useState<MangaChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [previewChapter, setPreviewChapter] = useState<MangaChapter | null>(
    null
  );
  const autoPreviewOpenedRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getMangaSeries(item.provider, item.id, { signal: controller.signal }),
      getMangaChapters(item.provider, item.id, {
        signal: controller.signal,
      }),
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
  }, [item.provider, item.id, reloadKey]);

  useEffect(() => {
    if (autoPreviewOpenedRef.current || loading || error || !chapters.length) {
      return;
    }
    if (autoPreviewFirst) {
      autoPreviewOpenedRef.current = true;
      setPreviewChapter(chapters[0]!);
    }
  }, [autoPreviewFirst, chapters, error, loading]);

  const detail = series ?? item;
  const counts = [
    item.bookCount !== undefined ? `${item.bookCount} 本` : '',
    item.pageCount !== undefined ? `${item.pageCount} 页` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Modal
        visible
        centered
        width="min(92vw, 760px)"
        title={detail.title}
        className={styles.modal}
        footer={
          <div className={styles.footer}>
            <Button onClick={onClose}>关闭</Button>
            <Button
              theme="solid"
              type="primary"
              icon={<IconDownload />}
              onClick={() => onDownload(item)}
            >
              下载全部
            </Button>
          </div>
        }
        onCancel={onClose}
      >
        <div className={styles.body}>
          <div className={styles.summary}>
            <div className={styles.meta}>
              <Tag size="small" color="blue">
                {item.providerName}
              </Tag>
              {detail.author ? (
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
            {detail.description ? (
              <Typography.Paragraph
                type="tertiary"
                size="small"
                ellipsis={{ rows: 3, expandable: true, collapsible: true }}
              >
                {detail.description}
              </Typography.Paragraph>
            ) : null}
            {detail.tags.length > 0 ? (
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
                      onClick={() => setPreviewChapter(chapter)}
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
        </div>
      </Modal>
      {previewChapter ? (
        <OnlineMangaPreviewModal
          provider={item.provider}
          chapterId={previewChapter.id}
          title={previewChapter.title}
          onClose={() => setPreviewChapter(null)}
        />
      ) : null}
    </>
  );
}
