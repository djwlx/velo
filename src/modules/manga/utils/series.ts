import path from 'node:path';

import type { MangaRow } from '../schema.js';

export function buildMangaLocalSeriesId(provider: string, seriesId: string): string {
  return `${provider}:${seriesId}`;
}

/** 从章节记录推断本地漫画所属系列目录（章节为系列目录本身时直接返回该目录）。 */
export function resolveLocalSeriesDirectory(rows: readonly MangaRow[]): string | undefined {
  for (const row of rows) {
    const local = row.localPath?.trim() || row.localCoverPath?.trim();
    if (!local) continue;
    const normalized = local.replaceAll('\\', '/');
    if (row.localPath && row.chapterId === '.') return normalized;
    const directory = path.posix.dirname(normalized);
    if (directory && directory !== '.') return directory;
  }
  return undefined;
}

export function selectCanonicalMangaRow(rows: readonly MangaRow[]): MangaRow | undefined {
  if (!rows.length) return undefined;
  const canonical = rows.find(
    (row) => row.localSeriesId === buildMangaLocalSeriesId(row.provider, row.seriesId),
  );
  return canonical ?? rows[0];
}
