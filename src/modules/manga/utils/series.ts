import type { MangaRow } from '../schema.js';

export function buildMangaLocalSeriesId(provider: string, seriesId: string): string {
  return `${provider}:${seriesId}`;
}

export function selectCanonicalMangaRow(rows: readonly MangaRow[]): MangaRow | undefined {
  if (!rows.length) return undefined;
  const canonical = rows.find(
    (row) => row.localSeriesId === buildMangaLocalSeriesId(row.provider, row.seriesId),
  );
  return canonical ?? rows[0];
}
