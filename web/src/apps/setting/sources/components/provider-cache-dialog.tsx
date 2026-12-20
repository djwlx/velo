import { useMemo, useState } from 'react';
import {
  DatePicker,
  Descriptions,
  Divider,
  Modal,
  Progress,
  RadioGroup,
  Space,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import { startPicProviderCache } from '@/services/integration';
import type {
  PicCacheJob,
  PicCachePreset,
  PicProviderCacheStats,
  PicProviderRow,
} from '@/services/integration';

import {
  addDays,
  computePresetRange,
  diffDaysInclusive,
  formatDateInput,
  formatRanges,
  parseDateParts,
} from '../utils';
import { Stack } from '@/components/stack';

const PRESET_OPTIONS = [
  { label: '指定日期', value: 'custom' },
  { label: '往前一周', value: 'previousWeek' },
  { label: '往前三个月', value: 'previousThreeMonths' },
];

export function ProviderCacheDialog({
  provider,
  stats,
  onClose,
  onStarted,
}: {
  provider: PicProviderRow;
  stats?: PicProviderCacheStats;
  onClose: () => void;
  onStarted: (provider: string, job: PicCacheJob) => void;
}) {
  const [cachePreset, setCachePreset] = useState<PicCachePreset>('custom');
  const [cacheStartDate, setCacheStartDate] = useState(() =>
    addDays(formatDateInput(new Date()), -6)
  );
  const [cacheEndDate, setCacheEndDate] = useState(() =>
    formatDateInput(new Date())
  );
  const [startingCache, setStartingCache] = useState(false);

  const targetJob = stats?.job ?? null;
  const targetJobRunning = targetJob?.state === 'running';
  const targetJobPercent =
    targetJob && targetJob.totalDays > 0
      ? Math.min(
          100,
          Math.round((targetJob.processedDays / targetJob.totalDays) * 100)
        )
      : 0;
  const previewRange = useMemo(() => {
    const today = formatDateInput(new Date());
    if (cachePreset === 'custom') {
      return { startDate: cacheStartDate, endDate: cacheEndDate };
    }
    return computePresetRange(stats, cachePreset, today);
  }, [cachePreset, cacheStartDate, cacheEndDate, stats]);
  const previewDays = useMemo(
    () =>
      previewRange.startDate &&
      previewRange.endDate &&
      previewRange.startDate <= previewRange.endDate
        ? diffDaysInclusive(previewRange.startDate, previewRange.endDate)
        : 0,
    [previewRange]
  );

  const handleStartCache = async () => {
    if (startingCache) return;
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
        provider: provider.provider,
        preset: cachePreset,
        ...(cachePreset === 'custom'
          ? { startDate: cacheStartDate, endDate: cacheEndDate }
          : {}),
      });
      onStarted(provider.provider, result.data);
      toast.add({
        type: 'success',
        title: `已开始缓存 ${provider.providerName}`,
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setStartingCache(false);
    }
  };

  return (
    <Modal
      visible
      title={`缓存数据 · ${provider.providerName}`}
      centered
      width="min(92vw, 560px)"
      okText="开始缓存"
      cancelText="关闭"
      confirmLoading={startingCache}
      okButtonProps={{ disabled: targetJobRunning }}
      onCancel={onClose}
      onOk={() => void handleStartCache()}
    >
      <Stack spacing={16}>
        <Descriptions
          column={1}
          data={[
            {
              key: '已缓存',
              value: `${stats?.cachedCount ?? 0} 条`,
            },
            {
              key: '本地缓存',
              value: `${stats?.localCount ?? 0} 条`,
            },
            {
              key: '已覆盖日期',
              value: formatRanges(stats?.ranges ?? []),
            },
          ]}
        />

        <RadioGroup
          type="button"
          value={cachePreset}
          options={PRESET_OPTIONS}
          disabled={targetJobRunning}
          onChange={(event) =>
            setCachePreset(String(event.target.value) as PicCachePreset)
          }
        />

        {cachePreset === 'custom' ? (
          <Space wrap>
            <Space vertical align="start" spacing={4}>
              <Typography.Text>开始日期</Typography.Text>
              <DatePicker
                type="date"
                format="yyyy-MM-dd"
                value={cacheStartDate}
                placeholder="选择开始日期"
                disabled={targetJobRunning}
                onChange={(_date, dateStr) =>
                  setCacheStartDate(typeof dateStr === 'string' ? dateStr : '')
                }
              />
            </Space>
            <Space vertical align="start" spacing={4}>
              <Typography.Text>结束日期</Typography.Text>
              <DatePicker
                type="date"
                format="yyyy-MM-dd"
                value={cacheEndDate}
                placeholder="选择结束日期"
                disabled={targetJobRunning}
                onChange={(_date, dateStr) =>
                  setCacheEndDate(typeof dateStr === 'string' ? dateStr : '')
                }
              />
            </Space>
          </Space>
        ) : null}

        <Typography.Text type="tertiary" size="small">
          {previewDays > 0
            ? `将缓存 ${previewRange.startDate} ~ ${previewRange.endDate}，共 ${previewDays} 天`
            : '日期范围无效'}
        </Typography.Text>

        {targetJob ? (
          <>
            <Divider margin="4px 0" />
            <Stack spacing={8}>
              <Space wrap align="center">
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
                <Typography.Text size="small">
                  已处理 {targetJob.processedDays}/{targetJob.totalDays} 天
                </Typography.Text>
                <Typography.Text size="small">
                  已缓存 {targetJob.cachedItems} 条
                </Typography.Text>
              </Space>
              <Progress
                percent={targetJobPercent}
                showInfo={false}
                size="small"
                aria-label="缓存进度"
              />
              <Typography.Text type="tertiary" size="small">
                缓存范围：{targetJob.startDate} ~ {targetJob.endDate}
                {targetJob.currentDate
                  ? `，当前日期：${targetJob.currentDate}`
                  : ''}
              </Typography.Text>
              {targetJob.error ? (
                <Typography.Text type="danger" size="small">
                  错误：{targetJob.error}
                </Typography.Text>
              ) : null}
            </Stack>
          </>
        ) : null}
      </Stack>
    </Modal>
  );
}
