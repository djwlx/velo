export type AutoUpdateProviderResult = {
  provider: string;
  state: string;
  cachedItems: number;
  error?: string;
};

export type AutoUpdateNotificationData = {
  providers: string[];
  startDate: string;
  endDate: string;
  results: AutoUpdateProviderResult[];
};

export function formatAutoUpdateNotificationText(input: AutoUpdateNotificationData): string {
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
  return lines.join('\n');
}
