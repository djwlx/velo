import { useState } from 'react';
import { IconImage } from '@douyinfe/semi-icons';
import { Tag, Typography } from '@douyinfe/semi-ui';

import { getMangaLocalCoverUrl } from '@/services/manga';
import type { MangaLibrarySeries } from '@/services/manga';

import styles from './index.module.scss';

const MAX_VISIBLE_TAGS = 3;

export function LocalSeriesCard({
  series,
  onOpen,
}: {
  series: MangaLibrarySeries;
  onOpen: (series: MangaLibrarySeries) => void;
}) {
  const localUrl = getMangaLocalCoverUrl(series.localSeriesId);
  const [coverSrc, setCoverSrc] = useState<string | undefined>(() =>
    series.localCoverPath ? localUrl : undefined
  );
  const [coverFailed, setCoverFailed] = useState(false);
  const visibleTags = series.tags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = Math.max(0, series.tags.length - visibleTags.length);

  const handleCoverError = () => {
    setCoverSrc(undefined);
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
        <span className={styles.chapterCount}>{series.chapterCount} 话</span>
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
          <Tag size="small" color="green">
            本地
          </Tag>
          <Tag size="small" color={series.organized ? 'green' : 'orange'}>
            {series.organized ? '已整理' : '未整理'}
          </Tag>
          {series.metadataMissing ? (
            <Tag size="small" color="grey">
              缺少 series.json
            </Tag>
          ) : null}
        </div>
        {series.authors.length > 0 ? (
          <Typography.Text
            type="tertiary"
            size="small"
            ellipsis={{ showTooltip: true }}
          >
            {series.authors.join('、')}
          </Typography.Text>
        ) : null}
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
