import { useState } from 'react';
import {
  IconDownload,
  IconEyeOpened,
  IconImage,
  IconSync,
} from '@douyinfe/semi-icons';
import { Button, Tag, Typography } from '@douyinfe/semi-ui';

import type { MangaSearchItem } from '../../hooks/useMangaSearch';
import styles from './index.module.scss';

const MAX_VISIBLE_TAGS = 3;

function MangaCardContent({ item }: { item: MangaSearchItem }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const hasCover = Boolean(item.coverUrl) && !coverFailed;
  const visibleTags = item.tags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = Math.max(0, item.tags.length - visibleTags.length);
  const counts = [
    item.bookCount !== undefined ? `${item.bookCount} 本` : '',
    item.pageCount !== undefined ? `${item.pageCount} 页` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <div className={styles.cover}>
        {hasCover ? (
          <img
            src={item.coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={styles.coverImage}
            onError={() => setCoverFailed(true)}
          />
        ) : (
          <div className={styles.coverFallback} aria-hidden="true">
            <IconImage />
          </div>
        )}
      </div>
      <div className={styles.info}>
        <Typography.Text
          strong
          ellipsis={{ rows: 2, showTooltip: true }}
          className={styles.title}
        >
          {item.title}
        </Typography.Text>
        <div className={styles.meta}>
          <Tag size="small" color="blue">
            {item.providerName}
          </Tag>
          {item.author ? (
            <Typography.Text
              type="tertiary"
              size="small"
              ellipsis={{ showTooltip: true }}
              className={styles.author}
            >
              {item.author}
            </Typography.Text>
          ) : null}
        </div>
        {counts ? (
          <Typography.Text
            type="tertiary"
            size="small"
            className={styles.counts}
          >
            {counts}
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
    </>
  );
}

export function SearchCard({
  item,
  following = false,
  onDownload,
  onFollow,
  onViewAll,
  onPreview,
}: {
  item: MangaSearchItem;
  following?: boolean;
  onDownload: (item: MangaSearchItem) => void;
  onFollow: (item: MangaSearchItem) => void;
  onViewAll: (item: MangaSearchItem) => void;
  onPreview: (item: MangaSearchItem) => void;
}) {
  const showViewAll = item.bookCount === undefined || item.bookCount > 1;
  return (
    <article className={styles.card}>
      {item.pageUrl ? (
        <a
          className={styles.link}
          href={item.pageUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`打开 ${item.title}（${item.providerName}）`}
        >
          <MangaCardContent item={item} />
        </a>
      ) : (
        <div className={styles.link}>
          <MangaCardContent item={item} />
        </div>
      )}
      <div className={styles.actions}>
        {showViewAll ? (
          <Button
            size="small"
            theme="borderless"
            onClick={() => onViewAll(item)}
          >
            {item.bookCount !== undefined && item.bookCount > 1
              ? `查看全部 ${item.bookCount} 本`
              : '查看全部'}
          </Button>
        ) : null}
        <Button
          size="small"
          theme="borderless"
          icon={<IconSync />}
          loading={following}
          onClick={() => onFollow(item)}
        >
          追更
        </Button>
        <Button
          size="small"
          theme="borderless"
          icon={<IconEyeOpened />}
          onClick={() => onPreview(item)}
        >
          预览
        </Button>
        <Button
          className={styles.downloadButton}
          size="small"
          theme="solid"
          type="primary"
          icon={<IconDownload />}
          onClick={() => onDownload(item)}
        >
          下载
        </Button>
      </div>
    </article>
  );
}
