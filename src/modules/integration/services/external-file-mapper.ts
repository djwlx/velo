import type { CachedPicRow } from '../repositories/external-files.js';
import type { PicCategory, PicItem } from '../types.js';
import { mergeTags, parseTags } from '../utils/tags.js';

export type CachedPicSearchItem = {
  id: number;
  provider: string;
  providerName: string;
  category: PicCategory;
  seriesId: string;
  pageUrl: string;
  title: string;
  url: string;
  imageIndex: number;
  width?: number;
  height?: number;
  tags: string[];
  keyword: string;
  publishedAt?: Date;
  createdAt: Date;
};

function rowFileUrl(row: CachedPicRow): string {
  return row.remoteUrl ?? row.localPath ?? '';
}

export function cachedRowToPicItem(row: CachedPicRow): PicItem {
  const category: PicCategory = row.category === 2 ? 2 : 1;
  const tags = mergeTags(parseTags(row.tags), parseTags(row.aiTags));
  const url = rowFileUrl(row);
  return {
    id: row.seriesId,
    title: row.title,
    url,
    pageUrl: row.seriesUrl,
    tags,
    ...(row.width ? { width: row.width } : {}),
    ...(row.height ? { height: row.height } : {}),
    images: [
      {
        url,
        ...(row.width ? { width: row.width } : {}),
        ...(row.height ? { height: row.height } : {}),
      },
    ],
    provider: row.source,
    providerName: row.sourceName,
    category,
    fileId: row.id,
    ...(row.localPath ? { localPath: row.localPath } : {}),
    downloadStatus: row.downloadStatus,
  };
}

export function cachedRowToSearchItem(row: CachedPicRow): CachedPicSearchItem {
  const category: PicCategory = row.category === 2 ? 2 : 1;
  return {
    id: row.id,
    provider: row.source,
    providerName: row.sourceName,
    category,
    seriesId: row.seriesId,
    pageUrl: row.seriesUrl,
    title: row.title,
    url: rowFileUrl(row),
    imageIndex: row.position,
    ...(row.width ? { width: row.width } : {}),
    ...(row.height ? { height: row.height } : {}),
    tags: mergeTags(parseTags(row.tags), parseTags(row.aiTags)),
    keyword: row.keywords,
    ...(row.publishedAt ? { publishedAt: row.publishedAt } : {}),
    createdAt: row.createdAt,
  };
}
