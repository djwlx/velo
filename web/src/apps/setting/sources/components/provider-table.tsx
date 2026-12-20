import { Button, Progress, Space, Switch, Table, Tag } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';

import type {
  PicProviderCacheStats,
  PicProviderRow,
} from '@/services/integration';

import { formatRanges } from '../utils';
import styles from './provider-table.module.scss';

const CATEGORY_LABELS: Record<PicProviderRow['category'], string> = {
  1: '三次元',
  2: '二次元',
};

export function ProviderTable({
  providers,
  loading,
  cacheStats,
  togglingProvider,
  autoUpdateProviders,
  togglingAutoUpdateProvider,
  onToggle,
  onToggleAutoUpdate,
  onPreview,
  onCache,
  onTag,
  onCleanup,
}: {
  providers: PicProviderRow[];
  loading: boolean;
  cacheStats: Record<string, PicProviderCacheStats>;
  togglingProvider: string | null;
  autoUpdateProviders: string[];
  togglingAutoUpdateProvider: string | null;
  onToggle: (provider: PicProviderRow, enabled: boolean) => void;
  onToggleAutoUpdate: (provider: PicProviderRow, enabled: boolean) => void;
  onPreview: (provider: PicProviderRow) => void;
  onCache: (provider: PicProviderRow) => void;
  onTag: (provider: PicProviderRow) => void;
  onCleanup: (provider: PicProviderRow) => void;
}) {
  const columns: ColumnProps<PicProviderRow>[] = [
    {
      key: 'provider',
      dataIndex: 'providerName',
      title: '提供方',
      render: (_value, item) => `${item.providerName} (${item.provider})`,
    },
    {
      key: 'category',
      dataIndex: 'category',
      title: '分类',
      render: (_value, item) => (
        <Tag color={item.category === 2 ? 'purple' : 'blue'}>
          {CATEGORY_LABELS[item.category]}
        </Tag>
      ),
    },
    {
      key: 'available',
      dataIndex: 'available',
      title: '可用状态',
      render: (_value, item) =>
        item.available === null ? (
          <Tag color="grey">检查中</Tag>
        ) : (
          <Tag color={item.available ? 'green' : 'red'}>
            {item.available ? '可用' : '不可用'}
          </Tag>
        ),
    },
    {
      key: 'enabled',
      dataIndex: 'enabled',
      title: '启用',
      render: (_value, item) => (
        <Switch
          checked={item.enabled}
          loading={togglingProvider === item.provider}
          disabled={
            loading ||
            (togglingProvider !== null && togglingProvider !== item.provider)
          }
          aria-label={`${item.enabled ? '禁用' : '启用'} ${item.providerName}`}
          onChange={(checked) => onToggle(item, checked)}
        />
      ),
    },
    {
      key: 'autoUpdate',
      title: '自动更新',
      width: 110,
      render: (_value, item) => {
        const autoUpdateEnabled = autoUpdateProviders.includes(item.provider);
        return (
          <Switch
            checked={autoUpdateEnabled}
            loading={togglingAutoUpdateProvider === item.provider}
            disabled={
              loading ||
              (togglingAutoUpdateProvider !== null &&
                togglingAutoUpdateProvider !== item.provider)
            }
            aria-label={`${autoUpdateEnabled ? '关闭' : '开启'} ${item.providerName} 自动更新`}
            onChange={(checked) => onToggleAutoUpdate(item, checked)}
          />
        );
      },
    },
    {
      key: 'cachedCount',
      title: '已缓存',
      width: 90,
      render: (_value, item) => cacheStats[item.provider]?.cachedCount ?? '-',
    },
    {
      key: 'localCount',
      title: '本地缓存',
      width: 100,
      render: (_value, item) => cacheStats[item.provider]?.localCount ?? '-',
    },
    {
      key: 'taggedCount',
      title: '已打标签',
      width: 100,
      render: (_value, item) => cacheStats[item.provider]?.taggedCount ?? '-',
    },
    {
      key: 'cacheRange',
      title: '缓存日期',
      width: 220,
      render: (_value, item) =>
        formatRanges(cacheStats[item.provider]?.ranges ?? []),
    },
    {
      key: 'cacheProgress',
      title: '缓存进度',
      width: 190,
      render: (_value, item) => {
        const job = cacheStats[item.provider]?.job;
        if (!job) return '-';
        if (job.state === 'running') {
          const percent =
            job.totalDays > 0
              ? Math.min(
                  100,
                  Math.round((job.processedDays / job.totalDays) * 100)
                )
              : 0;
          return (
            <div className={styles.cacheProgressCell}>
              <span>
                缓存中 {job.processedDays}/{job.totalDays} 天
              </span>
              <Progress
                percent={percent}
                showInfo={false}
                size="small"
                aria-label="缓存进度"
              />
              <span>{job.currentDate ?? ''}</span>
            </div>
          );
        }
        if (job.state === 'done') {
          return (
            <Tag color="green">
              已完成 {job.processedDays}/{job.totalDays} 天
            </Tag>
          );
        }
        return <Tag color="red">缓存失败</Tag>;
      },
    },
    {
      key: 'actions',
      title: '操作',
      width: 280,
      render: (_value, item) => (
        <Space wrap>
          <Button
            theme="borderless"
            type="primary"
            size="small"
            disabled={!item.enabled || item.available === null}
            aria-label={`预览 ${item.providerName}`}
            onClick={() => onPreview(item)}
          >
            预览
          </Button>
          <Button
            theme="borderless"
            type="primary"
            size="small"
            disabled={loading}
            aria-label={`缓存 ${item.providerName} 数据`}
            onClick={() => onCache(item)}
          >
            缓存数据
          </Button>
          <Button
            theme="borderless"
            type="primary"
            size="small"
            disabled={loading}
            aria-label={`为 ${item.providerName} 合集打标签`}
            onClick={() => onTag(item)}
          >
            打标签
          </Button>
          <Button
            theme="borderless"
            type="danger"
            size="small"
            disabled={loading}
            aria-label={`清理 ${item.providerName} 缓存`}
            onClick={() => onCleanup(item)}
          >
            清理缓存
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <Table<PicProviderRow>
      bordered={false}
      dataSource={providers}
      columns={columns}
      rowKey="provider"
      loading={loading && providers.length === 0}
      pagination={false}
    />
  );
}
