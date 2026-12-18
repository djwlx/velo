import { Checkbox, Tag } from '@douyinfe/semi-ui';
import { clsx } from 'clsx';

import { useInView } from '@/hooks/useInView';
import { getExternalGalleryImageUrl } from '@/services/integration';
import type { ExternalGalleryFolder } from '@/services/integration';

import styles from './index.module.scss';

const AI_TAG_COLORS = [
  'amber',
  'blue',
  'cyan',
  'green',
  'indigo',
  'light-blue',
  'light-green',
  'lime',
  'orange',
  'pink',
  'purple',
  'red',
  'teal',
  'violet',
  'yellow',
] as const;

function getAiTagColor(tag: string) {
  let hash = 0;
  for (let index = 0; index < tag.length; index += 1) {
    hash = (hash * 31 + tag.charCodeAt(index)) >>> 0;
  }
  return AI_TAG_COLORS[hash % AI_TAG_COLORS.length];
}

export function FolderCard({
  folder,
  selected,
  onToggle,
  onOpen,
}: {
  folder: ExternalGalleryFolder;
  selected: boolean;
  onToggle: (folder: ExternalGalleryFolder) => void;
  onOpen: (folder: ExternalGalleryFolder) => void;
}) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const aiTagSet = new Set(folder.aiTags);
  const seenTags = new Set<string>();
  const displayTags: Array<{ name: string; isAi: boolean }> = [];
  for (const tag of folder.tags) {
    if (aiTagSet.has(tag) || seenTags.has(tag)) continue;
    seenTags.add(tag);
    displayTags.push({ name: tag, isAi: false });
  }
  for (const tag of folder.aiTags) {
    if (seenTags.has(tag)) continue;
    seenTags.add(tag);
    displayTags.push({ name: tag, isAi: true });
  }

  return (
    <div className={styles.folderCardWrap}>
      <article
        className={clsx(
          styles.folderCard,
          selected && styles.folderCardSelected
        )}
      >
        <button
          type="button"
          className={styles.folderOpen}
          aria-label={`打开文件夹 ${folder.title || folder.seriesId}`}
          onClick={() => onOpen(folder)}
        >
          <div ref={ref} className={styles.folderCover}>
            {inView ? (
              <img
                src={getExternalGalleryImageUrl(folder.coverImageId)}
                alt=""
                loading="lazy"
                decoding="async"
                className={styles.folderCoverImage}
              />
            ) : null}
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
        <div className={styles.folderSelect}>
          <Checkbox
            checked={selected}
            aria-label={`选择合集 ${folder.title || folder.seriesId}`}
            onChange={() => onToggle(folder)}
          />
        </div>
      </article>
      {displayTags.length ? (
        <div className={styles.folderTags} role="tooltip">
          {displayTags.map(({ name, isAi }) => (
            <Tag
              key={name}
              size="small"
              color={isAi ? getAiTagColor(name) : 'white'}
            >
              {name}
            </Tag>
          ))}
        </div>
      ) : null}
    </div>
  );
}
