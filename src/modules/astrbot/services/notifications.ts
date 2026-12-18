import { AstrBotClient } from '../../../libs/astrbot/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import type { AutoUpdateNotificationData } from '../../integration/auto-update-notification.js';
import { formatAutoUpdateNotificationText } from '../../integration/auto-update-notification.js';
import { getAstrBotConfig } from '../config.js';

export async function sendAutoUpdateSuccessMessage(
  input: AutoUpdateNotificationData,
  signal?: AbortSignal,
): Promise<void> {
  const config = getAstrBotConfig();
  if (!config) throw new Error('AstrBot configuration is incomplete');
  const recipient = getConfigValue(ConfigKey.astrbotRecipient)?.trim() ?? '';
  if (!recipient) throw new Error('AstrBot recipient is not configured');

  await new AstrBotClient(config).im.sendMessage(
    {
      umo: recipient,
      message: formatAutoUpdateNotificationText(input),
    },
    signal ? { signal } : {},
  );
}
