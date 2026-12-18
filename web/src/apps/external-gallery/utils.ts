import type { ExternalGalleryFolder } from '@/services/integration';

export type ViewMode = 'images' | 'folders';

export const VIEW_OPTIONS = [
  { label: '相册视图', value: 'images' },
  { label: '文件夹视图', value: 'folders' },
];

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

export function formatDateHeading(date: string): string {
  const parts = date.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part)))
    return date;
  return dateHeadingFormatter.format(
    new Date(parts[0] as number, (parts[1] as number) - 1, parts[2])
  );
}
