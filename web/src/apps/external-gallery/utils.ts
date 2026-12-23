import type { ExternalGalleryFolder } from '@/services/integration';

export type ViewMode = 'images' | 'folders' | 'favorites';

export const VIEW_OPTIONS = [
  { label: '图片模式', value: 'images' },
  { label: '相册模式', value: 'folders' },
  { label: '我喜欢', value: 'favorites' },
];

export type AlbumDateGroup = {
  date: string;
  folders: ExternalGalleryFolder[];
};

const dateHeadingFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'short',
});

export function folderKey(
  folder: Pick<ExternalGalleryFolder, 'provider' | 'seriesId'>
): string {
  return `${folder.provider}:${folder.seriesId}`;
}

export function groupFoldersByDate(
  folders: ExternalGalleryFolder[]
): AlbumDateGroup[] {
  const groups: AlbumDateGroup[] = [];
  const groupMap = new Map<string, AlbumDateGroup>();
  for (const folder of folders) {
    let group = groupMap.get(folder.date);
    if (!group) {
      group = { date: folder.date, folders: [] };
      groupMap.set(folder.date, group);
      groups.push(group);
    }
    group.folders.push(folder);
  }
  return groups;
}

export function formatDateHeading(date: string): string {
  const parts = date.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part)))
    return date;
  return dateHeadingFormatter.format(
    new Date(parts[0] as number, (parts[1] as number) - 1, parts[2])
  );
}
