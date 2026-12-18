import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconRefresh } from '@douyinfe/semi-icons';
import {
  Button,
  Card,
  Descriptions,
  Input,
  Modal,
  Progress,
  RadioGroup,
  Space,
  Switch,
  Table,
  Tag,
} from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { saveConfigValues } from '@/services/config';
import {
  getPicCacheStats,
  getPicProviderList,
  getPicProviderStatus,
  startPicProviderCache,
} from '@/services/integration';
import type {
  PicCachePreset,
  PicProviderCacheStats,
  PicProviderRow,
} from '@/services/integration';
import { clearPics, clearVideos, get115CacheStats } from '@/services/pan115';

import styles from './index.module.scss';

type ClearTarget = 'pic' | 'video';

const CLEAR_LABELS: Record<ClearTarget, string> = {
  pic: '缓存图片',
  video: '缓存视频',
};

const CATEGORY_LABELS: Record<PicProviderRow['category'], number | string> = {
  1: '三次元',
  2: '二次元',
};

const PRESET_OPTIONS = [
  { label: '指定日期', value: 'custom' },
  { label: '往前一周', value: 'previousWeek' },
  { label: '往前三个月', value: 'previousThreeMonths' },
];

function formatDateInput(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateParts(value: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function addDays(value: string, days: number): string {
  const parts = parseDateParts(value);
  if (!parts) return value;
  return formatDateInput(new Date(parts[0], parts[1] - 1, parts[2] + days));
}

function addMonths(value: string, months: number): string {
  const parts = parseDateParts(value);
  if (!parts) return value;
  const [year, month, day] = parts;
  const monthIndex = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return formatDateInput(new Date(targetYear, targetMonth, Math.min(day, maxDay)));
}

function diffDaysInclusive(startDate: string, endDate: string): number {
  const start = parseDateParts(startDate);
  const end = parseDateParts(endDate);
  if (!start || !end) return 0;
  const startMs = Date.UTC(start[0], start[1] - 1, start[2]);
  const endMs = Date.UTC(end[0], end[1] - 1, end[2]);
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

function formatRanges(ranges: PicProviderCacheStats['ranges']): string {
  if (!ranges.length) return '暂无';
  return ranges
    .map((range) =>
      range.startDate === range.endDate
        ? range.startDate
        : `${range.startDate} ~ ${range.endDate}`,
    )
    .join('、');
}

function computePresetRange(
  stats: PicProviderCacheStats | undefined,
  preset: PicCachePreset,
  today: string,
): { startDate: string; endDate: string } {
  if (preset === 'custom') return { startDate: today, endDate: today };
  const earliestStart = stats?.ranges.length
    ? stats.ranges.reduce(
        (earliest, range) => (range.startDate < earliest ? range.startDate : earliest),
        stats.ranges[0]?.startDate ?? today,
      )
    : null;
  if (preset === 'previousWeek') {
    if (earliestStart) {
      return { startDate: addDays(earliestStart, -7), endDate: addDays(earliestStart, -1) };
    }
    return { startDate: addDays(today, -6), endDate: today };
  }
  if (earliestStart) {
    return { startDate: addMonths(earliestStart, -3), endDate: addDays(earliestStart, -1) };
  }
  return { startDate: addMonths(today, -3), endDate: today };
}

function AdminDashboardPage() {
  const { data, refetch } = useRequestQuery(get115CacheStats);
  const stats = data?.data;
  const [clearTarget, setClearTarget] = useState<ClearTarget>('pic');
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const [providers, setProviders] = useState<PicProviderRow[]>([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [togglingProvider, setTogglingProvider] = useState<string | null>(null);
  const requestControllerRef = useRef<AbortController | null>(null);

  const [cacheStats, setCacheStats] = useState<Record<string, PicProviderCacheStats>>({});
  const [cachePollKey, setCachePollKey] = useState(0);
  const [cacheTarget, setCacheTarget] = useState<PicProviderRow | null>(null);
  const [cacheOpen, setCacheOpen] = useState(false);
  const [cachePreset, setCachePreset] = useState<PicCachePreset>('custom');
  const [cacheStartDate, setCacheStartDate] = useState(() =>
    addDays(formatDateInput(new Date()), -6),
  );
  const [cacheEndDate, setCacheEndDate] = useState(() => formatDateInput(new Date()));
  const [startingCache, setStartingCache] = useState(false);

  const loadProviders = useCallback(async () => {
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setProvidersLoading(true);

    try {
      const list = await getPicProviderList();
      if (controller.signal.aborted) return;
      const rows: PicProviderRow[] = list.data.map((item) => ({
        ...item,
        available: null,
      }));
      setProviders(rows);

      await Promise.allSettled(
        rows.map(async (row) => {
          try {
            const result = await getPicProviderStatus(row.provider, {
              signal: controller.signal,
            });
            const status = result.data[0];
            if (!status || controller.signal.aborted) return;
            setProviders((current) =>
              current.map((item) =>
                item.provider === status.provider ? { ...item, ...status } : item,
              ),
            );
          } catch {
            if (controller.signal.aborted) return;
            setProviders((current) =>
              current.map((item) =>
                item.provider === row.provider ? { ...item, available: false } : item,
              ),
            );
          }
        }),
      );
    } catch {
      if (!controller.signal.aborted) {
        toast.add({ type: 'error', title: '获取图片提供方状态失败' });
      }
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        setProvidersLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadProviders();
    return () => requestControllerRef.current?.abort();
  }, [loadProviders]);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const result = await getPicCacheStats();
        if (cancelled) return;
        setCacheStats(
          Object.fromEntries(result.data.map((item) => [item.provider, item])),
        );
        const hasRunning = result.data.some((item) => item.job?.state === 'running');
        timer = window.setTimeout(poll, hasRunning ? 1_000 : 5_000);
      } catch {
        if (!cancelled) timer = window.setTimeout(poll, 5_000);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [cachePollKey]);

  const openClear = (target: ClearTarget) => {
    setClearTarget(target);
    setClearOpen(true);
  };

  const handleClear = async () => {
    if (clearing) return;

    setClearing(true);
    try {
      await (clearTarget === 'pic' ? clearPics() : clearVideos());
      toast.add({
        type: 'success',
        title: `已清空${CLEAR_LABELS[clearTarget]}`,
      });
      setClearOpen(false);
      await refetch();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setClearing(false);
    }
  };

  const handleToggleProvider = async (provider: PicProviderRow, enabled: boolean) => {
    if (togglingProvider) return;
    const disabledKeys = providers
      .filter((item) => !item.enabled)
      .map((item) => item.provider);
    const nextDisabled = new Set(disabledKeys);
    if (enabled) nextDisabled.delete(provider.provider);
    else nextDisabled.add(provider.provider);

    const previous = providers;
    setProviders((current) =>
      current.map((item) =>
        item.provider === provider.provider ? { ...item, enabled } : item,
      ),
    );
    setTogglingProvider(provider.provider);

    try {
      await saveConfigValues({
        disabledPicProviders: JSON.stringify([...nextDisabled]),
      });
      toast.add({
        type: 'success',
        title: enabled ? `已启用 ${provider.providerName}` : `已禁用 ${provider.providerName}`,
      });
    } catch {
      setProviders(previous);
    } finally {
      setTogglingProvider(null);
    }
  };

  const previewProvider = (provider: PicProviderRow) => {
    const url = `/api/integration/pic/random?provider=${encodeURIComponent(provider.provider)}&mode=image`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openCacheModal = (provider: PicProviderRow) => {
    const today = formatDateInput(new Date());
    setCacheTarget(provider);
    setCachePreset('custom');
    setCacheStartDate(addDays(today, -6));
    setCacheEndDate(today);
    setCacheOpen(true);
  };

  const handleStartCache = async () => {
    if (!cacheTarget || startingCache) return;
    if (
      cachePreset === 'custom' &&
      (!cacheStartDate ||
        !cacheEndDate ||
        !parseDateParts(cacheStartDate) ||
        !parseDateParts(cacheEndDate) ||
        cacheStartDate > cacheEndDate)
    ) {
      toast.add({ type: 'warning', title: '请选择正确的缓存日期范围' });
      return;
    }

    setStartingCache(true);
    try {
      const result = await startPicProviderCache({
        provider: cacheTarget.provider,
        preset: cachePreset,
        ...(cachePreset === 'custom'
          ? { startDate: cacheStartDate, endDate: cacheEndDate }
          : {}),
      });
      setCacheStats((current) => {
        const previous = current[cacheTarget.provider];
        return {
          ...current,
          [cacheTarget.provider]: {
            provider: cacheTarget.provider,
            cachedCount: previous?.cachedCount ?? 0,
            localCount: previous?.localCount ?? 0,
            ranges: previous?.ranges ?? [],
            cachedFrom: previous?.cachedFrom ?? null,
            cachedTo: previous?.cachedTo ?? null,
            job: result.data,
          },
        };
      });
      toast.add({ type: 'success', title: `已开始缓存 ${cacheTarget.providerName}` });
      setCachePollKey((value) => value + 1);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setStartingCache(false);
    }
  };

  const targetCacheStats = cacheTarget ? cacheStats[cacheTarget.provider] : undefined;
  const targetJob = targetCacheStats?.job ?? null;
  const targetJobRunning = targetJob?.state === 'running';
  const targetJobPercent =
    targetJob && targetJob.totalDays > 0
      ? Math.min(100, Math.round((targetJob.processedDays / targetJob.totalDays) * 100))
      : 0;
  const previewRange = useMemo(() => {
    const today = formatDateInput(new Date());
    if (cachePreset === 'custom') {
      return { startDate: cacheStartDate, endDate: cacheEndDate };
    }
    return computePresetRange(targetCacheStats, cachePreset, today);
  }, [cachePreset, cacheStartDate, cacheEndDate, targetCacheStats]);
  const previewDays = useMemo(
    () =>
      previewRange.startDate && previewRange.endDate && previewRange.startDate <= previewRange.endDate
        ? diffDaysInclusive(previewRange.startDate, previewRange.endDate)
        : 0,
    [previewRange],
  );

  const providerColumns: ColumnProps<PicProviderRow>[] = [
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
            providersLoading || (togglingProvider !== null && togglingProvider !== item.provider)
          }
          aria-label={`${item.enabled ? '禁用' : '启用'} ${item.providerName}`}
          onChange={(checked) => void handleToggleProvider(item, checked)}
        />
      ),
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
      key: 'cacheRange',
      title: '缓存日期',
      width: 220,
      render: (_value, item) => formatRanges(cacheStats[item.provider]?.ranges ?? []),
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
              ? Math.min(100, Math.round((job.processedDays / job.totalDays) * 100))
              : 0;
          return (
            <div className={styles.cacheProgressCell}>
              <span>
                缓存中 {job.processedDays}/{job.totalDays} 天
              </span>
              <Progress percent={percent} showInfo={false} size="small" aria-label="缓存进度" />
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
      width: 170,
      render: (_value, item) => (
        <Space wrap>
          <Button
            theme="borderless"
            type="primary"
            size="small"
            disabled={!item.enabled || item.available === null}
            aria-label={`预览 ${item.providerName}`}
            onClick={() => previewProvider(item)}
          >
            预览
          </Button>
          <Button
            theme="borderless"
            type="primary"
            size="small"
            disabled={providersLoading}
            aria-label={`缓存 ${item.providerName} 数据`}
            onClick={() => openCacheModal(item)}
          >
            缓存数据
          </Button>
        </Space>
      ),
    },
  ];

  const dashboard = [
    { key: '缓存图片数量', value: stats?.cachedRandomPicCount ?? '-' },
    { key: '缓存视频数量', value: stats?.cachedRandomVideoCount ?? '-' },
  ];

  const clearLabel = CLEAR_LABELS[clearTarget];

  return (
    <>
      <Card bordered={false} title="仪表盘">
        <Descriptions data={dashboard} />
        <Space className={styles.actions}>
          <Button type="danger" onClick={() => openClear('pic')}>
            清空缓存图片
          </Button>
          <Button type="danger" onClick={() => openClear('video')}>
            清空缓存视频
          </Button>
        </Space>

        <Modal
          visible={clearOpen}
          title={`清空${clearLabel}`}
          centered
          okText="清空"
          cancelText="取消"
          confirmLoading={clearing}
          okButtonProps={{ type: 'danger' }}
          onCancel={() => setClearOpen(false)}
          onOk={() => void handleClear()}
        >
          确定要清空全部{clearLabel}吗？清空后随机页面将取不到内容，直到重新缓存文件列表。
        </Modal>
      </Card>

      <Card
        bordered={false}
        title="图片提供方"
        className={styles.providersCard}
        headerExtraContent={
          <Button
            theme="borderless"
            type="tertiary"
            icon={<IconRefresh spin={providersLoading} />}
            aria-label="刷新图片提供方状态"
            onClick={() => {
              if (!providersLoading) {
                void loadProviders();
                setCachePollKey((value) => value + 1);
              }
            }}
          />
        }
      >
        <Table<PicProviderRow>
          bordered={false}
          dataSource={providers}
          columns={providerColumns}
          rowKey="provider"
          loading={providersLoading && providers.length === 0}
          pagination={false}
        />
      </Card>

      <Modal
        visible={cacheOpen}
        title={cacheTarget ? `缓存数据 · ${cacheTarget.providerName}` : '缓存数据'}
        centered
        width={560}
        okText="开始缓存"
        cancelText="关闭"
        confirmLoading={startingCache}
        okButtonProps={{ disabled: targetJobRunning }}
        onCancel={() => setCacheOpen(false)}
        onOk={() => void handleStartCache()}
      >
        {cacheTarget ? (
          <div className={styles.cacheModalContent}>
            <div className={styles.cacheSummary}>
              <p className={styles.cacheSummaryText}>
                已缓存 {targetCacheStats?.cachedCount ?? 0} 条，本地缓存{' '}
                {targetCacheStats?.localCount ?? 0} 条
              </p>
              <p className={styles.cacheSummaryText}>
                已覆盖日期：{formatRanges(targetCacheStats?.ranges ?? [])}
              </p>
            </div>

            <RadioGroup
              type="button"
              value={cachePreset}
              options={PRESET_OPTIONS}
              disabled={targetJobRunning}
              onChange={(event) => setCachePreset(String(event.target.value) as PicCachePreset)}
            />

            {cachePreset === 'custom' ? (
              <div className={styles.dateInputs}>
                <label className={styles.cacheLabel}>
                  <span>开始日期</span>
                  <Input
                    type="date"
                    value={cacheStartDate}
                    disabled={targetJobRunning}
                    onChange={(value) => setCacheStartDate(value)}
                  />
                </label>
                <label className={styles.cacheLabel}>
                  <span>结束日期</span>
                  <Input
                    type="date"
                    value={cacheEndDate}
                    disabled={targetJobRunning}
                    onChange={(value) => setCacheEndDate(value)}
                  />
                </label>
              </div>
            ) : null}

            <p className={styles.presetHint}>
              {previewDays > 0
                ? `将缓存 ${previewRange.startDate} ~ ${previewRange.endDate}，共 ${previewDays} 天`
                : '日期范围无效'}
            </p>

            {targetJob ? (
              <div className={styles.cacheProgress}>
                <div className={styles.cacheProgressMeta}>
                  <Tag
                    color={
                      targetJob.state === 'running'
                        ? 'blue'
                        : targetJob.state === 'done'
                          ? 'green'
                          : 'red'
                    }
                  >
                    {targetJob.state === 'running'
                      ? '缓存中'
                      : targetJob.state === 'done'
                        ? '已完成'
                        : '缓存失败'}
                  </Tag>
                  <span>
                    已处理 {targetJob.processedDays}/{targetJob.totalDays} 天
                  </span>
                  <span>已缓存 {targetJob.cachedItems} 条</span>
                </div>
                <Progress
                  percent={targetJobPercent}
                  showInfo={false}
                  size="small"
                  aria-label="缓存进度"
                />
                <p className={styles.presetHint}>
                  缓存范围：{targetJob.startDate} ~ {targetJob.endDate}
                  {targetJob.currentDate ? `，当前日期：${targetJob.currentDate}` : ''}
                </p>
                {targetJob.error ? (
                  <p className={styles.cacheError}>错误：{targetJob.error}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });
