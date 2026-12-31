import { IconCalendar } from '@douyinfe/semi-icons';
import { Checkbox, Tag } from '@douyinfe/semi-ui';

import type { ExternalGalleryFolder } from '@/services/integration';

import { folderKey, formatDateHeading } from '../../../utils';
import type { AlbumDateGroup } from '../../../utils';
import { FolderCard } from '../folder-card';
import styles from './index.module.scss';

export function AlbumSection({
  group,
  selectedFolders,
  onToggleFolder,
  onToggleFolders,
  onOpenFolder,
}: {
  group: AlbumDateGroup;
  selectedFolders: Record<string, ExternalGalleryFolder>;
  onToggleFolder: (folder: ExternalGalleryFolder) => void;
  onToggleFolders: (folders: ExternalGalleryFolder[]) => void;
  onOpenFolder: (folder: ExternalGalleryFolder) => void;
}) {
  const selectedCount = group.folders.filter((folder) =>
    Boolean(selectedFolders[folderKey(folder)])
  ).length;
  const allSelected =
    group.folders.length > 0 && selectedCount === group.folders.length;
  const someSelected = selectedCount > 0 && !allSelected;

  return (
    <section
      id={`gallery-date-${group.date}`}
      className={styles.section}
      aria-labelledby={`gallery-date-heading-${group.date}`}
    >
      <header className={styles.header}>
        <div className={styles.title}>
          <IconCalendar aria-hidden="true" />
          <h2 id={`gallery-date-heading-${group.date}`}>
            {formatDateHeading(group.date)}
          </h2>
          <span className={styles.dateRaw}>{group.date}</span>
        </div>
        <div className={styles.meta}>
          <Tag color="blue">{group.folders.length} 个合集</Tag>
          <Checkbox
            className={styles.select}
            checked={allSelected}
            indeterminate={someSelected}
            disabled={!group.folders.length}
            aria-label={`${allSelected ? '取消选择' : '选择'} ${group.date} 的合集`}
            onChange={() => onToggleFolders(group.folders)}
          >
            选择当天
            {selectedCount ? ` (${selectedCount}/${group.folders.length})` : ''}
          </Checkbox>
        </div>
      </header>
      <div className={styles.folderGrid}>
        {group.folders.map((folder) => (
          <FolderCard
            key={folderKey(folder)}
            folder={folder}
            selected={Boolean(selectedFolders[folderKey(folder)])}
            onToggle={onToggleFolder}
            onOpen={onOpenFolder}
          />
        ))}
      </div>
    </section>
  );
}
