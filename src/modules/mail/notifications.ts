import { listActiveAdminEmails } from '../auth/role/repository.js';
import { getMailConfig } from './config.js';
import { sendMail } from './sender.js';

export type AutoUpdateProviderResult = {
  provider: string;
  state: string;
  cachedItems: number;
  error?: string;
};

export type AutoUpdateSuccessNotification = {
  providers: string[];
  startDate: string;
  endDate: string;
  results: AutoUpdateProviderResult[];
};

export async function sendAutoUpdateSuccessMail(
  input: AutoUpdateSuccessNotification,
): Promise<void> {
  const config = getMailConfig();
  if (!config) throw new Error('Email configuration is incomplete');
  const recipients = listActiveAdminEmails();
  if (!recipients.length) throw new Error('No active admin recipients');

  const lines = [
    'Velo 自动更新已执行完成。',
    '',
    `日期范围：${input.startDate} ~ ${input.endDate}`,
    `提供方：${input.providers.join('、')}`,
    '',
    '执行结果：',
    ...input.results.map(
      (item) =>
        `- ${item.provider}: ${item.state}（缓存 ${item.cachedItems} 条）${item.error ? `，错误：${item.error}` : ''}`,
    ),
  ];
  const text = lines.join('\n');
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
