export type AutoUpdateProviderResult = {
  provider: string;
  state: string;
  cachedItems: number;
  error?: string;
};

export type AutoUpdateNotificationData = {
  providers: string[];
  since: number;
  results: AutoUpdateProviderResult[];
};

export function formatAutoUpdateNotificationText(input: AutoUpdateNotificationData): string {
  const lines = [
    'Velo 自动更新已执行完成。',
    '',
    `执行时间：${new Date(input.since).toLocaleString('zh-CN', { hour12: false })}`,
    `提供方：${input.providers.join('、')}`,
    '',
    '执行结果：',
    ...input.results.map(
      (item) =>
        `- ${item.provider}: ${item.state}（新增 ${item.cachedItems} 个系列）${item.error ? `，错误：${item.error}` : ''}`,
    ),
  ];
  return lines.join('\n');
}
