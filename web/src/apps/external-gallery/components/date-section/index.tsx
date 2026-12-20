import { IconCalendar } from '@douyinfe/semi-icons';
import { Button, Checkbox, Tag } from '@douyinfe/semi-ui';

import type {
  ExternalGalleryDateGroup,
  ExternalGalleryFolder,
} from '@/services/integration';

import type {
  ExpandedDateState,
  ExpandedFolderState,
} from '../../hooks/useExternalGallery';
import { folderKey, formatDateHeading } from '../../utils';
import { FolderCard } from '../folder-card';
import { GalleryImageGrid } from '../image-grid';
import type { ViewMode } from '../../utils';
import styles from './index.module.scss';

function folderCountLabel(selected: number, total: number): string {
  return total > 0 ? ` (${selected}/${total})` : '';
}

export function GalleryDateSection({
  group,
  viewMode,
  expanded,
  expandedFolders,
  selectedFolders,
  onExpand,
  onExpandFolders,
  onToggleFolder,
  onToggleDateFolders,
  onOpenFolder,
}: {
  group: ExternalGalleryDateGroup;
  viewMode: ViewMode;
  expanded?: ExpandedDateState;
  expandedFolders?: ExpandedFolderState;
  selectedFolders: Record<string, ExternalGalleryFolder>;
  onExpand: (group: ExternalGalleryDateGroup) => void;
  onExpandFolders: (group: ExternalGalleryDateGroup) => void;
  onToggleFolder: (folder: ExternalGalleryFolder) => void;
  onToggleDateFolders: (folders: ExternalGalleryFolder[]) => void;
  onOpenFolder: (folder: ExternalGalleryFolder) => void;
}) {
  const images = expanded?.images ?? group.previewImages;
  const totalImages = expanded?.total ?? group.imageCount;
  const hasMoreImages = viewMode === 'images' && images.length < totalImages;
  const folders = expandedFolders?.folders ?? group.folders;
  const totalFolders = expandedFolders?.total ?? group.seriesCount;
  const hasMoreFolders =
    viewMode === 'folders' && folders.length < totalFolders;
  const selectedFolderCount = folders.filter((folder) =>
    Boolean(selectedFolders[folderKey(folder)])
  ).length;
  const allDateSelected =
    folders.length > 0 && selectedFolderCount === folders.length;
  const someDateSelected = selectedFolderCount > 0 && !allDateSelected;

  return (
    <section
      id={`gallery-date-${group.date}`}
      className={styles.dateSection}
      aria-labelledby={`gallery-date-heading-${group.date}`}
    >
      <header className={styles.dateHeader}>
        <div className={styles.dateTitle}>
          <IconCalendar aria-hidden="true" />
          <h2 id={`gallery-date-heading-${group.date}`}>
            {formatDateHeading(group.date)}
          </h2>
          <span className={styles.dateRaw}>{group.date}</span>
        </div>
        <div className={styles.dateMeta}>
          <Tag color="blue">{totalImages} 张图片</Tag>
          <Tag>{totalFolders} 个合集</Tag>
          {viewMode === 'folders' ? (
            <Checkbox
              className={styles.dateSelect}
              checked={allDateSelected}
              indeterminate={someDateSelected}
              disabled={!folders.length}
              aria-label={`${allDateSelected ? '取消选择' : '选择'} ${group.date} 的合集`}
              onChange={() => onToggleDateFolders(folders)}
            >
              选择当天{folderCountLabel(selectedFolderCount, folders.length)}
            </Checkbox>
          ) : null}
        </div>
      </header>

      {viewMode === 'images' ? (
        <>
          {images.length ? (
            <GalleryImageGrid images={images} />
          ) : (
            <p className={styles.emptyHint}>暂无图片</p>
          )}
          {hasMoreImages ? (
            <div className={styles.loadMoreRow}>
              <Button
                theme="borderless"
                type="primary"
                loading={expanded?.loading}
                onClick={() => onExpand(group)}
              >
                查看更多
              </Button>
            </div>
          ) : null}
        </>
      ) : folders.length ? (
        <>
          <div className={styles.folderGrid}>
            {folders.map((folder) => (
              <FolderCard
                key={folderKey(folder)}
                folder={folder}
                selected={Boolean(selectedFolders[folderKey(folder)])}
                onToggle={onToggleFolder}
                onOpen={onOpenFolder}
              />
            ))}
          </div>
          {hasMoreFolders ? (
            <div className={styles.loadMoreRow}>
              <Button
                theme="borderless"
                type="primary"
                loading={expandedFolders?.loading}
                onClick={() => onExpandFolders(group)}
              >
                查看更多
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className={styles.emptyHint}>暂无文件夹</p>
      )}
    </section>
  );
}
