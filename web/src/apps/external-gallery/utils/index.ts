import type {
  ExternalGalleryFolder,
  ExternalGalleryImage,
} from '@/services/integration';

export type ViewMode = 'images' | 'folders' | 'favorites';

export const VIEW_LABELS: Record<ViewMode, string> = {
  images: '图片模式',
  folders: '相册模式',
  favorites: '我喜欢',
};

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

export function getAiTagColor(tag: string) {
  let hash = 0;
  for (let index = 0; index < tag.length; index += 1) {
    hash = (hash * 31 + tag.charCodeAt(index)) >>> 0;
  }
  return AI_TAG_COLORS[hash % AI_TAG_COLORS.length];
}

export function buildFolderDisplayTags(
  folder: Pick<ExternalGalleryFolder, 'tags' | 'aiTags'>
): Array<{ name: string; isAi: boolean }> {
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
  return displayTags;
}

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

export function buildAlbumPath(provider: string, seriesId: string): string {
  const params = new URLSearchParams({ provider, seriesId });
  return `/external-gallery/album?${params.toString()}`;
}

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

export function getGalleryImageRemoteUrl(
  image: Pick<ExternalGalleryImage, 'cloudflareUrl'>
): string | undefined {
  const cloudflareUrl = image.cloudflareUrl?.trim();
  return cloudflareUrl || undefined;
}
