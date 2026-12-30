import type { TaskRecord, TaskStatus } from '@/services/task';

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; color: 'grey' | 'blue' | 'green' | 'red' }
> = {
  pending: { label: '等待中', color: 'grey' },
  running: { label: '运行中', color: 'blue' },
  done: { label: '已完成', color: 'green' },
  failed: { label: '失败', color: 'red' },
  cancelled: { label: '已取消', color: 'grey' },
};

export const TASK_STATUS_OPTIONS = [
  { label: '全部状态', value: '' },
  { label: '等待中', value: 'pending' },
  { label: '运行中', value: 'running' },
  { label: '已完成', value: 'done' },
  { label: '失败', value: 'failed' },
  { label: '已取消', value: 'cancelled' },
];

export const TASK_TYPE_LABELS: Record<string, string> = {
  'pic.provider.cache': '图源缓存',
  'pic.tag.folder': '合集打标签',
  'pic.download.folder': '下载合集',
  'pic.cloudflare.upload': 'Cloudflare 上传',
  'manga.download.series': '下载漫画',
  'pan115.cache': '115 目录缓存',
};

export const TASK_TYPE_OPTIONS = [
  { label: '全部类型', value: '' },
  ...Object.entries(TASK_TYPE_LABELS).map(([value, label]) => ({
    label,
    value,
  })),
];

const RESULT_LABELS: Record<string, string> = {
  total: '总数',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
  running: '运行中',
  pending: '等待中',
  fetched: '已获取系列',
  saved: '已写入系列',
  skipped: '已跳过系列',
  tags: '标签',
  totalFiles: '文件数',
  processedFiles: '已处理',
  downloadedFiles: '已下载',
  skippedFiles: '已跳过',
  failedFiles: '失败文件',
  cachedFiles: '缓存文件',
  pics: '合集',
  cloudflareUrl: '上传链接',
};

const EXTRA_LABELS: Record<string, string> = {
  provider: '图源',
  limit: '缓存系列数',
  date: '日期',
  force: '强制刷新',
  seriesId: '合集 ID',
  quality: '画质',
  rowId: '记录 ID',
  fileId: '图片 ID',
  title: '标题',
  startDate: '开始日期',
  endDate: '结束日期',
  cid: '目录 ID',
  name: '目录名',
  fileClass: '文件类型',
  delayMs: '请求延迟',
};

export function summarizeTaskExtra(
  extra: Record<string, unknown>
): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(extra)) {
    if (value === null || value === undefined || value === '') continue;
    const label = EXTRA_LABELS[key] ?? key;
    if (typeof value === 'boolean') {
      entries.push([label, value ? '是' : '否']);
    } else if (typeof value === 'string' || typeof value === 'number') {
      entries.push([label, String(value)]);
    } else if (Array.isArray(value)) {
      const values = value.filter(
        (item): item is string | number =>
          typeof item === 'string' || typeof item === 'number'
      );
      if (values.length) entries.push([label, values.join('、')]);
    }
  }
  return entries;
}

export function formatDateTime(value: number | null): string {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

export function formatDuration(start: number, end: number | null): string {
  if (!end || end < start) return '-';
  const seconds = Math.max(0, Math.round((end - start) / 1000));
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  const remainSeconds = seconds % 60;
  if (minutes < 60) return `${minutes} 分 ${remainSeconds} 秒`;
  const hours = Math.floor(minutes / 60);
  return `${hours} 小时 ${minutes % 60} 分`;
}

export function taskProgressPercent(task: TaskRecord): number {
  if (task.progress.total <= 0) return task.status === 'done' ? 100 : 0;
  return Math.min(
    100,
    Math.round((task.progress.current / task.progress.total) * 100)
  );
}

export function summarizeTaskResult(
  result: Record<string, unknown> | null
): string[] {
  if (!result) return [];
  const parts: string[] = [];
  for (const [key, value] of Object.entries(result)) {
    const label = RESULT_LABELS[key] ?? key;
    if (Array.isArray(value)) {
      const values = value.filter(
        (item): item is string | number =>
          typeof item === 'string' || typeof item === 'number'
      );
      if (values.length) parts.push(`${label}：${values.join('、')}`);
      else if (value.length) parts.push(`${label}：${value.length} 个`);
      continue;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      parts.push(`${label}：${String(value)}`);
      continue;
    }
    if (typeof value === 'string' && value.length <= 80) {
      parts.push(`${label}：${value}`);
    }
  }
  return parts;
}

export function taskTypeLabel(type: string): string {
  return TASK_TYPE_LABELS[type] ?? type;
}
