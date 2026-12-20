import { useMemo, useState } from 'react';
import {
  DatePicker,
  Modal,
  Progress,
  RadioGroup,
  Tag,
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
import styles from './provider-cache-dialog.module.scss';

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
      width={560}
      okText="开始缓存"
      cancelText="关闭"
      confirmLoading={startingCache}
      okButtonProps={{ disabled: targetJobRunning }}
      onCancel={onClose}
      onOk={() => void handleStartCache()}
    >
      <div className={styles.content}>
        <div className={styles.summary}>
          <p className={styles.summaryText}>
            已缓存 {stats?.cachedCount ?? 0} 条，本地缓存{' '}
            {stats?.localCount ?? 0} 条
          </p>
          <p className={styles.summaryText}>
            已覆盖日期：{formatRanges(stats?.ranges ?? [])}
          </p>
        </div>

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
          <div className={styles.dateInputs}>
            <label className={styles.label}>
              <span>开始日期</span>
              <DatePicker
                type="date"
                format="yyyy-MM-dd"
                className={styles.datePicker}
                value={cacheStartDate}
                placeholder="选择开始日期"
                disabled={targetJobRunning}
                onChange={(_date, dateStr) =>
                  setCacheStartDate(typeof dateStr === 'string' ? dateStr : '')
                }
              />
            </label>
            <label className={styles.label}>
              <span>结束日期</span>
              <DatePicker
                type="date"
                format="yyyy-MM-dd"
                className={styles.datePicker}
                value={cacheEndDate}
                placeholder="选择结束日期"
                disabled={targetJobRunning}
                onChange={(_date, dateStr) =>
                  setCacheEndDate(typeof dateStr === 'string' ? dateStr : '')
                }
              />
            </label>
          </div>
        ) : null}

        <p className={styles.hint}>
          {previewDays > 0
            ? `将缓存 ${previewRange.startDate} ~ ${previewRange.endDate}，共 ${previewDays} 天`
            : '日期范围无效'}
        </p>

        {targetJob ? (
          <div className={styles.progress}>
            <div className={styles.progressMeta}>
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
            <p className={styles.hint}>
              缓存范围：{targetJob.startDate} ~ {targetJob.endDate}
              {targetJob.currentDate
                ? `，当前日期：${targetJob.currentDate}`
                : ''}
            </p>
            {targetJob.error ? (
              <p className={styles.error}>错误：{targetJob.error}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
