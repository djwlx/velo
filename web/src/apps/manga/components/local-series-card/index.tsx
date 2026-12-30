import { useState } from 'react';
import { IconImage } from '@douyinfe/semi-icons';
import { Tag, Typography } from '@douyinfe/semi-ui';

import { getMangaLocalCoverUrl } from '@/services/manga';
import type { MangaLibrarySeries } from '@/services/manga';

import styles from './index.module.scss';

const MAX_VISIBLE_TAGS = 3;

function progressStatus(series: MangaLibrarySeries) {
  if (series.downloadedCount >= series.chapterCount) return 'green';
  if (series.failedCount > 0 && series.downloadedCount === 0) return 'red';
  if (series.downloadedCount > 0) return 'blue';
  return 'grey';
}

function progressLabel(series: MangaLibrarySeries) {
  if (series.downloadedCount >= series.chapterCount) return '已保存';
  if (series.failedCount > 0 && series.downloadedCount === 0) return '下载失败';
  if (series.downloadedCount > 0) return '部分保存';
  return '等待下载';
}

export function LocalSeriesCard({
  series,
  onOpen,
}: {
  series: MangaLibrarySeries;
  onOpen: (series: MangaLibrarySeries) => void;
}) {
  const localUrl = getMangaLocalCoverUrl(series.localSeriesId);
  const [coverSrc, setCoverSrc] = useState<string | undefined>(() =>
    series.localCoverPath ? localUrl : series.coverUrl
  );
  const [coverFailed, setCoverFailed] = useState(false);
  const visibleTags = series.tags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = Math.max(0, series.tags.length - visibleTags.length);

  const handleCoverError = () => {
    if (coverSrc === localUrl && series.coverUrl) {
      setCoverSrc(series.coverUrl);
      return;
    }
    setCoverFailed(true);
  };

  return (
    <button
      type="button"
      className={styles.card}
      aria-label={`打开 ${series.title}`}
      onClick={() => onOpen(series)}
    >
      <div className={styles.cover}>
        {coverSrc && !coverFailed ? (
          <img
            src={coverSrc}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={styles.coverImage}
            onError={handleCoverError}
          />
        ) : (
          <div className={styles.coverFallback} aria-hidden="true">
            <IconImage />
          </div>
        )}
        <span className={styles.chapterCount}>
          {series.downloadedCount}/{series.chapterCount} 话
        </span>
      </div>
      <div className={styles.info}>
        <Typography.Text
          strong
          ellipsis={{ rows: 2, showTooltip: true }}
          className={styles.title}
        >
          {series.title}
        </Typography.Text>
        <div className={styles.meta}>
          {series.localChapterCount > 0 ? (
            <Tag size="small" color="green">
              本地
            </Tag>
          ) : null}
          {series.sources.length > 0 || series.localChapterCount === 0 ? (
            <Tag size="small" color="blue">
              {series.sources[0]?.providerName ?? series.providerName}
            </Tag>
          ) : null}
          {series.sources.length > 1 ? (
            <Tag size="small" color="cyan">
              {series.sources.length} 个来源
            </Tag>
          ) : null}
          <Tag size="small" color={progressStatus(series)}>
            {progressLabel(series)}
          </Tag>
        </div>
        {visibleTags.length > 0 ? (
          <div className={styles.tags}>
            {visibleTags.map((tag) => (
              <Tag key={tag} size="small" color="white">
                {tag}
              </Tag>
            ))}
            {hiddenTagCount > 0 ? (
              <Tag size="small" color="grey">
                +{hiddenTagCount}
              </Tag>
            ) : null}
          </div>
        ) : null}
      </div>
    </button>
  );
}
