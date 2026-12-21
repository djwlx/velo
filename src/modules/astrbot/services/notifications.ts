import { AstrBotClient, AstrBotTimeoutError } from '../../../libs/astrbot/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { getAstrBotConfig } from './config.js';

// 文本和图片消息由 AstrBot 同步转发到平台，耗时可能明显超过 SDK 默认的 10 秒。
const NOTIFICATION_TIMEOUT_MS = 60_000;

export type AstrBotNotificationImage = {
  data: Blob;
  filename: string;
  contentType?: string;
};

export function isAstrBotNotificationTimeout(error: unknown): boolean {
  return error instanceof AstrBotTimeoutError;
}

function resolveNotificationTarget(): { client: AstrBotClient; recipient: string } {
  const config = getAstrBotConfig();
  if (!config) throw new Error('AstrBot configuration is incomplete');
  const recipient = getConfigValue(ConfigKey.astrbotRecipient)?.trim() ?? '';
  if (!recipient) throw new Error('AstrBot recipient is not configured');
  return { client: new AstrBotClient(config), recipient };
}

export async function sendConfiguredAstrBotText(text: string, signal?: AbortSignal): Promise<void> {
  const { client, recipient } = resolveNotificationTarget();
  await client.im.sendMessage(
    { umo: recipient, message: text },
    { ...(signal ? { signal } : {}), timeoutMs: NOTIFICATION_TIMEOUT_MS },
  );
}

export async function uploadConfiguredAstrBotImage(
  image: AstrBotNotificationImage,
  signal?: AbortSignal,
): Promise<string> {
  const { client } = resolveNotificationTarget();
  const attachment = await client.files.upload(image.data, {
    filename: image.filename,
    ...(image.contentType ? { contentType: image.contentType } : {}),
    ...(signal ? { signal } : {}),
    timeoutMs: NOTIFICATION_TIMEOUT_MS,
  });
  if (!attachment.attachment_id) {
    throw new Error('AstrBot file upload returned no attachment_id');
  }
  return attachment.attachment_id;
}

export async function sendConfiguredAstrBotImage(
  attachmentId: string,
  signal?: AbortSignal,
): Promise<void> {
  const { client, recipient } = resolveNotificationTarget();
  await client.im.sendMessage(
    { umo: recipient, message: [{ type: 'image', attachment_id: attachmentId }] },
    { ...(signal ? { signal } : {}), timeoutMs: NOTIFICATION_TIMEOUT_MS },
  );
}
