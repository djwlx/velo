import { useEffect, useState } from 'react';
import { IconLoading } from '@douyinfe/semi-icons';
import { Modal, Tag, Typography } from '@douyinfe/semi-ui';

import { getMangaLibrarySeries } from '@/services/manga';
import type { MangaLibrarySeriesDetail } from '@/services/manga';

import styles from './index.module.scss';

const QUALITY_LABELS: Record<string, string> = {
  original: '原图',
  high: '高清',
  medium: '标清',
  low: '低清',
  resampled: '1280x',
};

function qualityLabel(quality: string) {
  return QUALITY_LABELS[quality] ?? (/^\d+$/.test(quality) ? `${quality}x` : quality);
}

function formatFileSize(size?: number) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function chapterStatusColor(status: string) {
  if (status === 'done') return 'green';
  if (status === 'failed') return 'red';
  if (status === 'downloading') return 'blue';
  return 'grey';
}

function chapterStatusLabel(status: string) {
  if (status === 'done') return '已保存';
  if (status === 'failed') return '失败';
  if (status === 'downloading') return '下载中';
  return '等待';
}

export function LocalSeriesModal({
  provider,
  seriesId,
  onClose,
}: {
  provider: MangaLibrarySeriesDetail['series']['provider'];
  seriesId: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<MangaLibrarySeriesDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void getMangaLibrarySeries(provider, seriesId, {
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setDetail(response.data);
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载章节失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [provider, seriesId]);

  return (
    <Modal
      visible
      centered
      width="min(92vw, 760px)"
      title={detail?.series.title ?? '本地漫画'}
      footer={null}
      onCancel={onClose}
    >
      {loading ? (
        <div className={styles.loadingState}>
          <IconLoading spin />
          <span>正在加载章节…</span>
        </div>
      ) : null}
      {error ? <div className={styles.errorState}>{error}</div> : null}
      {detail ? (
        <div className={styles.content}>
          <div className={styles.summary}>
            <div className={styles.meta}>
              <Tag size="small" color="blue">
                {detail.series.providerName}
              </Tag>
              <Tag size="small">
                {detail.series.downloadedCount}/{detail.series.chapterCount} 话已保存
              </Tag>
              {detail.series.failedCount > 0 ? (
                <Tag size="small" color="red">
                  {detail.series.failedCount} 话失败
                </Tag>
              ) : null}
            </div>
            {detail.series.description ? (
              <Typography.Paragraph
                type="tertiary"
                size="small"
                ellipsis={{ rows: 3, expandable: true, collapsible: true }}
              >
                {detail.series.description}
              </Typography.Paragraph>
            ) : null}
            {detail.series.tags.length > 0 ? (
              <div className={styles.tags}>
                {detail.series.tags.map((tag) => (
                  <Tag key={tag} size="small" color="white">
                    {tag}
                  </Tag>
                ))}
              </div>
            ) : null}
          </div>
          <div className={styles.chapterList}>
            {detail.chapters.map((chapter) => (
              <div key={chapter.id} className={styles.chapterRow}>
                <div className={styles.chapterMain}>
                  <span className={styles.chapterIndex}>{chapter.index}</span>
                  <div className={styles.chapterText}>
                    <Typography.Text strong ellipsis={{ showTooltip: true }}>
                      {chapter.title}
                    </Typography.Text>
                    <Typography.Text
                      type="tertiary"
                      size="small"
                      ellipsis={{ showTooltip: true }}
                      className={styles.chapterMeta}
                    >
                      {[
                        chapter.pageCount ? `${chapter.pageCount} 页` : '',
                        qualityLabel(chapter.quality),
                        formatFileSize(chapter.fileSize),
                        chapter.localPath ?? '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Typography.Text>
                    {chapter.downloadError ? (
                      <Typography.Text
                        type="danger"
                        size="small"
                        ellipsis={{ showTooltip: true }}
                        className={styles.chapterMeta}
                      >
                        {chapter.downloadError}
                      </Typography.Text>
                    ) : null}
                  </div>
                </div>
                <Tag size="small" color={chapterStatusColor(chapter.downloadStatus)}>
                  {chapterStatusLabel(chapter.downloadStatus)}
                </Tag>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
