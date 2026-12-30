import path from 'node:path';

import { ErrorCode } from '@velo/shared';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import {
  deleteMangaAssociation,
  getMangaAssociationBySource,
  listMangaAssociations,
  listMangaRowsByLocalSeries,
  updateMangaSeriesLocalCoverPath,
  updateMangaSeriesMetadata,
  upsertMangaAssociation,
} from '../repositories/library.js';
import type { MangaLibraryAssociationRow } from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import type { MangaProviderKey, ProviderSeries } from '../types.js';
import { selectCanonicalMangaRow } from '../utils/series.js';
import { buildMangaCoverPath, writeMangaLocalFile } from '../utils/storage.js';
import { getMangaLibrarySeries } from './library.js';
import type { MangaLibrarySeriesDetail } from './library.js';
import { syncMangaLibraryFiles } from './metadata.js';
import {
  getMangaProviderName,
  getMangaProviderSeriesRaw,
  isMangaProviderKey,
  isProviderReady,
  MangaProviderNotConfiguredError,
  fetchMangaProviderProxyImage,
} from './providers.js';

const MAX_TAGS = 100;

export type MangaScrapeResult =
  | { ok: true; detail: MangaLibrarySeriesDetail }
  | {
      ok: false;
      status: 400 | 404 | 409 | 502;
      code: ErrorCode;
      message: MessageKey;
    };

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function parseMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function normalizeScrapedTags(tags: readonly string[] | undefined, fallback: string[]): string[] {
  if (!tags?.length) return fallback;
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = raw.trim().slice(0, 50);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    normalized.push(tag);
    if (normalized.length >= MAX_TAGS) break;
  }
  return normalized.length ? normalized : fallback;
}

function seriesDirectoryOf(rows: readonly MangaRow[]): string | undefined {
  const localRow = rows.find(
    (row) =>
      (row.origin === 'local' || row.provider === 'local') && (row.localPath || row.localCoverPath),
  );
  const chosen = localRow ?? rows.find((row) => row.localPath || row.localCoverPath);
  if (!chosen) return undefined;
  const value = (chosen.localPath ?? chosen.localCoverPath)!.trim().replaceAll('\\', '/');
  if (!value) return undefined;
  if (chosen.localPath && chosen.chapterId === '.') return value;
  const directory = path.posix.dirname(value);
  return directory && directory !== '.' ? directory : undefined;
}

async function applyScrapedMetadata(
  localSeriesId: string,
  provider: MangaProviderKey,
  series: ProviderSeries,
): Promise<void> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  const canonical = selectCanonicalMangaRow(rows) ?? rows[0];
  if (!canonical) return;
  const existingMetadata = parseMetadata(canonical.metadata);
  const existingTags = parseStringArray(canonical.tags);
  const authors = series.authors?.length
    ? series.authors
    : series.author
      ? [series.author]
      : Array.isArray(existingMetadata.authors)
        ? existingMetadata.authors.filter((value): value is string => typeof value === 'string')
        : [];
  const metadata: Record<string, unknown> = {
    ...existingMetadata,
    ...(authors.length ? { authors, author: authors[0] } : {}),
    ...(series.artists?.length ? { artists: series.artists } : {}),
    ...(series.aliases?.length ? { aliases: series.aliases } : {}),
    ...(series.status ? { status: series.status } : {}),
    ...(series.publishedAt ? { publishedAt: series.publishedAt } : {}),
    ...(series.pageCount !== undefined ? { pageCount: series.pageCount } : {}),
    ...(series.bookCount !== undefined ? { bookCount: series.bookCount } : {}),
  };
  const title = series.title.trim().slice(0, 300) || canonical.seriesTitle || canonical.seriesId;
  const description = (series.description?.trim() || canonical.description).slice(0, 10000);
  const tags = normalizeScrapedTags(series.tags, existingTags);
  const seriesUrl = series.pageUrl?.trim() || canonical.seriesUrl;
  updateMangaSeriesMetadata(localSeriesId, {
    seriesTitle: title,
    description,
    tags,
    metadata,
    seriesUrl,
    ...(series.coverUrl ? { seriesCoverUrl: series.coverUrl } : {}),
  });

  if (series.coverUrl) {
    try {
      const cover = await fetchMangaProviderProxyImage(provider, series.coverUrl);
      const jpeg = await sharp(Buffer.from(cover.data))
        .rotate()
        .resize({ width: 1200, height: 1800, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer();
      const directory = seriesDirectoryOf(rows);
      if (directory) {
        const coverPath = buildMangaCoverPath(directory);
        await writeMangaLocalFile(coverPath, jpeg);
        updateMangaSeriesLocalCoverPath(localSeriesId, coverPath);
      }
    } catch (error) {
      rootLogger.warn({ err: error, localSeriesId, provider }, 'scrape manga cover failed');
    }
  }

  await syncMangaLibraryFiles(localSeriesId);
}

export async function linkMangaLibrarySeries(input: {
  localSeriesId: string;
  provider: string;
  seriesId: string;
}): Promise<MangaScrapeResult> {
  const localSeriesId = input.localSeriesId.trim();
  const providerValue = input.provider.trim().toLowerCase();
  const providerSeriesId = input.seriesId.trim();
  if (
    !localSeriesId ||
    localSeriesId.length > 500 ||
    invalidSeriesId(providerSeriesId) ||
    !isMangaProviderKey(providerValue)
  ) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  if (!listMangaRowsByLocalSeries(localSeriesId).length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  if (!isProviderReady(providerValue)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotConfigured',
    };
  }
  const existing = getMangaAssociationBySource(providerValue, providerSeriesId);
  if (existing && existing.localSeriesId !== localSeriesId) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaAssociationConflict',
    };
  }
  let series: ProviderSeries;
  try {
    series = await getMangaProviderSeriesRaw(providerValue, providerSeriesId);
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'mangaProviderNotConfigured',
      };
    }
    rootLogger.warn(
      { err: error, localSeriesId, provider: providerValue, seriesId: providerSeriesId },
      'fetch manga provider series for scrape failed',
    );
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderDetailFailed',
    };
  }
  upsertMangaAssociation({
    localSeriesId,
    provider: providerValue,
    providerName: getMangaProviderName(providerValue),
    providerSeriesId,
    title: series.title,
  });
  await applyScrapedMetadata(localSeriesId, providerValue, series);
  const detail = getMangaLibrarySeries(localSeriesId);
  if (!detail) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  return { ok: true, detail };
}

export async function scrapeMangaLibrarySeries(input: {
  localSeriesId: string;
  provider?: string;
  seriesId?: string;
}): Promise<MangaScrapeResult> {
  const localSeriesId = input.localSeriesId.trim();
  if (!localSeriesId || localSeriesId.length > 500) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  if (!listMangaRowsByLocalSeries(localSeriesId).length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  const associations = listMangaAssociations(localSeriesId).filter((association) =>
    isMangaProviderKey(association.provider),
  );
  const providerParam = input.provider?.trim().toLowerCase();
  const seriesIdParam = input.seriesId?.trim();
  const association: MangaLibraryAssociationRow | undefined =
    providerParam || seriesIdParam
      ? associations.find(
          (item) =>
            (!providerParam || item.provider === providerParam) &&
            (!seriesIdParam || item.providerSeriesId === seriesIdParam),
        )
      : associations[0];
  if (!association || !isMangaProviderKey(association.provider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaSourceNotLinked',
    };
  }
  const provider = association.provider;
  if (!isProviderReady(provider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotConfigured',
    };
  }
  let series: ProviderSeries;
  try {
    series = await getMangaProviderSeriesRaw(provider, association.providerSeriesId);
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'mangaProviderNotConfigured',
      };
    }
    rootLogger.warn(
      { err: error, localSeriesId, provider, seriesId: association.providerSeriesId },
      'rescan manga provider series failed',
    );
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderDetailFailed',
    };
  }
  upsertMangaAssociation({
    localSeriesId,
    provider,
    providerName: getMangaProviderName(provider),
    providerSeriesId: association.providerSeriesId,
    title: series.title,
  });
  await applyScrapedMetadata(localSeriesId, provider, series);
  const detail = getMangaLibrarySeries(localSeriesId);
  if (!detail) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  return { ok: true, detail };
}

export function unlinkMangaLibrarySeries(input: {
  localSeriesId: string;
  provider: string;
  seriesId: string;
}):
  | { ok: true; deleted: number }
  | { ok: false; status: 404; code: ErrorCode; message: MessageKey } {
  const deleted = deleteMangaAssociation(
    input.localSeriesId.trim(),
    input.provider.trim().toLowerCase(),
    input.seriesId.trim(),
  );
  if (!deleted) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaSourceNotLinked',
    };
  }
  return { ok: true, deleted };
}

function invalidSeriesId(value: string): boolean {
  return !value || value.length > 500;
}
