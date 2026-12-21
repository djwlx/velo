import { rootLogger } from '../../../libs/logger.js';
import {
  isAstrBotNotificationTimeout,
  sendConfiguredAstrBotImage,
  sendConfiguredAstrBotText,
  uploadConfiguredAstrBotImage,
} from '../../astrbot/services/notifications.js';
import type { AstrBotNotificationImage } from '../../astrbot/services/notifications.js';
import { getConfigValue, setConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { listExternalFileRowsByDateRange } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import type { AutoUpdateNotificationData } from '../utils/auto-update-notification.js';
import { formatAutoUpdateNotificationText } from '../utils/auto-update-notification.js';
import { openExternalFile } from './external-file.js';
import { extensionFromImage } from './local-files.js';

const AUTO_UPDATE_IMAGE_LIMIT = 5;
const AUTO_UPDATE_IMAGE_HISTORY_LIMIT = 35;

function errorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}

function readSentImageIds(): number[] {
  const raw = getConfigValue(ConfigKey.autoUpdateMessageSentImages);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids = parsed.filter(
      (item): item is number => typeof item === 'number' && Number.isSafeInteger(item) && item > 0,
    );
    return [...new Set(ids)];
  } catch {
    return [];
  }
}

function writeSentImageIds(ids: number[]): void {
  setConfigValue(
    ConfigKey.autoUpdateMessageSentImages,
    JSON.stringify(ids.slice(-AUTO_UPDATE_IMAGE_HISTORY_LIMIT)),
  );
}

function recordSentImageIds(ids: number[]): void {
  try {
    const nextIds = [...new Set([...readSentImageIds(), ...ids])];
    writeSentImageIds(nextIds);
  } catch (error) {
    rootLogger.error({ err: error }, 'auto update sent image state save failed');
  }
}

export function pickRandomUpdatedImages(
  rows: CachedPicRow[],
  excludedIds: Set<number>,
  limit = AUTO_UPDATE_IMAGE_LIMIT,
): CachedPicRow[] {
  const unique = new Map<number, CachedPicRow>();
  for (const row of rows) {
    if (!row.remoteUrl?.trim()) continue;
    if (excludedIds.has(row.id) || unique.has(row.id)) continue;
    unique.set(row.id, row);
  }

  const pool = [...unique.values()];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = pool[index];
    const target = pool[swapIndex];
    if (!current || !target) continue;
    pool[index] = target;
    pool[swapIndex] = current;
  }
  return pool.slice(0, Math.max(0, limit));
}

async function downloadUpdatedImage(row: CachedPicRow): Promise<AstrBotNotificationImage> {
  const file = await openExternalFile(row);
  if (!file.contentType.toLowerCase().startsWith('image/')) {
    throw new Error(`invalid content type: ${file.contentType}`);
  }
  const bytes = new Uint8Array(await new Response(file.body).arrayBuffer());
  if (!bytes.length) throw new Error('empty file');
  const extension = extensionFromImage(row.remoteUrl ?? row.localPath, file.contentType);
  return {
    data: new Blob([bytes], { type: file.contentType }),
    filename: `image-${row.id}.${extension}`,
    contentType: file.contentType,
  };
}

function rowLabel(row: CachedPicRow): string {
  const provider = row.sourceName || row.source;
  const title = row.title.trim() || row.seriesId || `#${row.id}`;
  return `${provider} / ${title}`;
}

async function sendFailureText(text: string): Promise<void> {
  try {
    await sendConfiguredAstrBotText(text);
  } catch (error) {
    rootLogger.error({ err: error }, 'auto update message failure notification failed');
  }
}

export async function sendAutoUpdateMessageNotification(
  input: AutoUpdateNotificationData,
): Promise<void> {
  const doneProviders = input.results
    .filter((item) => item.state === 'done')
    .map((item) => item.provider);
  const providerKeys = input.results.length > 0 ? doneProviders : input.providers;

  let selectionError: unknown = null;
  let rows: CachedPicRow[] = [];
  if (providerKeys.length) {
    try {
      rows = listExternalFileRowsByDateRange(providerKeys, input.startDate, input.endDate);
    } catch (error) {
      selectionError = error;
      rootLogger.error({ err: error }, 'auto update image selection failed');
    }
  }

  const sentIds = readSentImageIds();
  const candidates = selectionError
    ? []
    : pickRandomUpdatedImages(rows, new Set(sentIds), AUTO_UPDATE_IMAGE_LIMIT);

  const summaryLines = [formatAutoUpdateNotificationText(input), ''];
  if (selectionError) summaryLines.push('本次图片选取失败。');
  else if (candidates.length)
    summaryLines.push(`将推送本次更新的 ${candidates.length} 张随机图片。`);
  else summaryLines.push('本次没有可推送的新图片。');

  try {
    await sendConfiguredAstrBotText(summaryLines.join('\n'));
  } catch (error) {
    if (isAstrBotNotificationTimeout(error)) {
      rootLogger.warn(
        { err: error },
        'auto update summary message timed out; result is uncertain, skipping follow-up notifications',
      );
    } else {
      rootLogger.error({ err: error }, 'auto update summary message failed');
    }
    return;
  }

  if (selectionError) {
    await sendFailureText(`Velo 自动更新图片选取失败。\n原因：${errorMessage(selectionError)}`);
    return;
  }
  if (!candidates.length) return;

  const uploaded: Array<{ id: number; attachmentId: string }> = [];
  const failures: Array<{ row: CachedPicRow; error: unknown }> = [];
  for (const row of candidates) {
    try {
      const image = await downloadUpdatedImage(row);
      const attachmentId = await uploadConfiguredAstrBotImage(image);
      uploaded.push({ id: row.id, attachmentId });
    } catch (error) {
      rootLogger.error(
        { err: error, provider: row.source, seriesId: row.seriesId },
        'auto update image download or upload failed',
      );
      failures.push({ row, error });
    }
  }

  // 超时说明请求可能已在 AstrBot 侧处理完成，再补发失败通知会造成重复消息。
  const reportableFailures = failures.filter(({ error }) => !isAstrBotNotificationTimeout(error));
  if (reportableFailures.length) {
    await sendFailureText(
      [
        `Velo 自动更新图片发送失败 ${reportableFailures.length} 张：`,
        ...reportableFailures.map(({ row, error }) => `- ${rowLabel(row)}：${errorMessage(error)}`),
      ].join('\n'),
    );
  }
  if (failures.length > reportableFailures.length) {
    rootLogger.warn(
      { count: failures.length - reportableFailures.length },
      'auto update image upload timed out; skipping failure notification to avoid duplicate messages',
    );
  }
  if (!uploaded.length) return;

  // 逐张发送，避免多张图片合并在一个请求里被 AstrBot 顺序处理时总耗时超过单次请求超时。
  let sentCount = 0;
  for (const item of uploaded) {
    try {
      await sendConfiguredAstrBotImage(item.attachmentId);
      recordSentImageIds([item.id]);
      sentCount += 1;
    } catch (error) {
      if (isAstrBotNotificationTimeout(error)) {
        // 消息很可能已经送达，记录为已发送，避免下次再次推送同一张图片。
        rootLogger.warn(
          { err: error, fileId: item.id },
          'auto update image message timed out; assuming delivered to avoid duplicate notifications',
        );
        recordSentImageIds([item.id]);
        sentCount += 1;
        break;
      }
      rootLogger.error({ err: error, fileId: item.id }, 'auto update image message failed');
      await sendFailureText(`Velo 自动更新图片消息发送失败。\n原因：${errorMessage(error)}`);
      return;
    }
  }
  rootLogger.info({ count: sentCount }, 'auto update image message notification sent');
}

export async function sendAutoUpdateFailureMessage(error: unknown): Promise<void> {
  await sendConfiguredAstrBotText(`Velo 自动更新执行失败。\n原因：${errorMessage(error)}`);
}
