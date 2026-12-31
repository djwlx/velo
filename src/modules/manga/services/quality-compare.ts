import { ErrorCode } from '@velo/shared';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import type { MangaProviderKey } from '../types.js';
import { listChapterImageNames, readChapterImage } from '../utils/chapter-content.js';
import { resolveLocalChapterPath } from './local-library.js';
import {
  fetchMangaProviderPageImage,
  getMangaDownloadQualities,
  getMangaProviderName,
  getMangaProviderPagesRaw,
  isMangaProviderKey,
  isProviderReady,
  isSupportedMangaQuality,
  MangaProviderNotConfiguredError,
} from './providers.js';

export type MangaImageQualityStats = {
  width: number;
  height: number;
  format: string;
  bytes: number;
  megapixels: number;
};

export type MangaChapterQualitySide = {
  chapterId: string;
  pageCount: number;
  image: MangaImageQualityStats;
};

export type MangaLibraryQualityCompare = {
  localSeriesId: string;
  provider: MangaProviderKey;
  providerName: string;
  quality: string;
  local: MangaChapterQualitySide;
  remote: MangaChapterQualitySide;
};

export type MangaLibraryQualityCompareResult =
  | { ok: true; compare: MangaLibraryQualityCompare }
  | {
      ok: false;
      status: 400 | 404 | 502;
      code: ErrorCode;
      message: MessageKey;
    };

async function readImageQualityStats(
  data: Uint8Array,
  fallbackFormat: string,
): Promise<MangaImageQualityStats | null> {
  try {
    const metadata = await sharp(Buffer.from(data)).metadata();
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (!width || !height) return null;
    return {
      width,
      height,
      format: metadata.format ?? fallbackFormat,
      bytes: data.byteLength,
      megapixels: Number(((width * height) / 1_000_000).toFixed(2)),
    };
  } catch {
    return null;
  }
}

export async function compareMangaLibraryQuality(input: {
  localSeriesId: string;
  localChapterId: number;
  provider: string;
  remoteChapterId: string;
  quality?: string;
}): Promise<MangaLibraryQualityCompareResult> {
  const localSeriesId = input.localSeriesId.trim();
  const remoteChapterId = input.remoteChapterId.trim();
  const providerValue = input.provider.trim().toLowerCase();
  if (
    !localSeriesId ||
    !remoteChapterId ||
    remoteChapterId.length > 500 ||
    !isMangaProviderKey(providerValue)
  ) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const provider = providerValue;
  if (!isProviderReady(provider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotConfigured',
    };
  }
  const quality =
    input.quality?.trim() || getMangaDownloadQualities(provider)[0]?.value || 'original';
  if (!isSupportedMangaQuality(provider, quality)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaDownloadInvalidQuality',
    };
  }
  const resolved = await resolveLocalChapterPath(localSeriesId, input.localChapterId);
  if (!resolved) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibraryChapterNotFound',
    };
  }
  const localPageNames = await listChapterImageNames(resolved.localPath);
  const localImage = await readChapterImage(resolved.localPath, 0);
  if (!localPageNames.length || !localImage) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibraryPageNotFound',
    };
  }
  const localStats = await readImageQualityStats(
    localImage.data,
    localImage.contentType.split('/').at(-1) ?? 'unknown',
  );
  if (!localStats) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }

  let remotePages;
  try {
    remotePages = await getMangaProviderPagesRaw(provider, remoteChapterId, { quality });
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
      { err: error, localSeriesId, provider, remoteChapterId },
      'load remote pages for quality compare failed',
    );
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderPagesFailed',
    };
  }
  const firstPage = remotePages[0];
  if (!firstPage) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibraryPageNotFound',
    };
  }
  let remoteStats: MangaImageQualityStats | null;
  try {
    const remoteImage = await fetchMangaProviderPageImage(provider, firstPage, { quality });
    remoteStats = await readImageQualityStats(
      remoteImage.data,
      remoteImage.contentType.split('/').at(-1) ?? 'unknown',
    );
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
      { err: error, localSeriesId, provider, remoteChapterId },
      'load remote image for quality compare failed',
    );
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderRequestFailed',
    };
  }
  if (!remoteStats) {
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderRequestFailed',
    };
  }

  return {
    ok: true,
    compare: {
      localSeriesId,
      provider,
      providerName: getMangaProviderName(provider),
      quality,
      local: {
        chapterId: String(resolved.chapter.id),
        pageCount: localPageNames.length,
        image: localStats,
      },
      remote: {
        chapterId: remoteChapterId,
        pageCount: remotePages.length,
        image: remoteStats,
      },
    },
  };
}
