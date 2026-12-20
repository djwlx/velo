import { listActiveAdminEmails } from '../../auth/role/repository.js';
import type { AutoUpdateNotificationData } from '../../integration/utils/auto-update-notification.js';
import { formatAutoUpdateNotificationText } from '../../integration/utils/auto-update-notification.js';
import { getMailConfig } from './config.js';
import { sendMail } from './sender.js';

export async function sendAutoUpdateSuccessMail(input: AutoUpdateNotificationData): Promise<void> {
  const config = getMailConfig();
  if (!config) throw new Error('Email configuration is incomplete');
  const recipients = listActiveAdminEmails();
  if (!recipients.length) throw new Error('No active admin recipients');

  const text = formatAutoUpdateNotificationText(input);
  for (const to of recipients) {
    await sendMail(
      {
        to,
        subject: 'Velo 自动更新执行完成',
        text,
      },
      config,
    );
  }
}
