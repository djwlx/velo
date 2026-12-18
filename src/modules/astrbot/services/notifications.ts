import { AstrBotClient } from '../../../libs/astrbot/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { getAstrBotConfig } from '../config.js';

export type AstrBotNotificationImage = {
  data: Blob;
  filename: string;
  contentType?: string;
};

function resolveNotificationTarget(): { client: AstrBotClient; recipient: string } {
  const config = getAstrBotConfig();
  if (!config) throw new Error('AstrBot configuration is incomplete');
  const recipient = getConfigValue(ConfigKey.astrbotRecipient)?.trim() ?? '';
  if (!recipient) throw new Error('AstrBot recipient is not configured');
  return { client: new AstrBotClient(config), recipient };
}

export async function sendConfiguredAstrBotText(text: string, signal?: AbortSignal): Promise<void> {
  const { client, recipient } = resolveNotificationTarget();
  await client.im.sendMessage({ umo: recipient, message: text }, signal ? { signal } : {});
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
  });
  if (!attachment.attachment_id) {
    throw new Error('AstrBot file upload returned no attachment_id');
  }
  return attachment.attachment_id;
}

export async function sendConfiguredAstrBotImages(
  attachmentIds: string[],
  signal?: AbortSignal,
): Promise<void> {
  if (!attachmentIds.length) return;
  const { client, recipient } = resolveNotificationTarget();
  const message = attachmentIds.map((attachment_id) => ({
    type: 'image' as const,
    attachment_id,
  }));
  await client.im.sendMessage({ umo: recipient, message }, signal ? { signal } : {});
}
