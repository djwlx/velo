import { useEffect, useMemo, useState } from 'react';
import {
  DatePicker,
  Divider,
  Modal,
  Progress,
  Space,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import { getPicTaggingStatus, startPicTagging } from '@/services/integration';
import type { PicProviderRow, PicTagJob } from '@/services/integration';

import {
  addDays,
  diffDaysInclusive,
  formatDateInput,
  parseDateParts,
} from '../utils';
import { Stack } from '@/components/stack';

export function ProviderTagDialog({
  provider,
  onClose,
}: {
  provider: PicProviderRow;
  onClose: () => void;
}) {
  const [startDate, setStartDate] = useState(() =>
    addDays(formatDateInput(new Date()), -6)
  );
  const [endDate, setEndDate] = useState(() => formatDateInput(new Date()));
  const [starting, setStarting] = useState(false);
  const [job, setJob] = useState<PicTagJob | null>(null);
  const [pollKey, setPollKey] = useState(0);

  const targetJobRunning = job?.state === 'running';
  const targetJobPercent =
    job && job.totalFolders > 0
      ? Math.min(
          100,
          Math.round((job.processedFolders / job.totalFolders) * 100)
        )
      : 0;
  const previewDays = useMemo(
    () =>
      startDate &&
      endDate &&
      parseDateParts(startDate) &&
      parseDateParts(endDate) &&
      startDate <= endDate
        ? diffDaysInclusive(startDate, endDate)
        : 0,
    [startDate, endDate]
  );

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const result = await getPicTaggingStatus(provider.provider);
        if (cancelled) return;
        setJob(result.data);
        if (result.data?.state === 'running') {
          timer = window.setTimeout(poll, 1_000);
        }
      } catch {
        if (!cancelled) timer = window.setTimeout(poll, 3_000);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [pollKey, provider.provider]);

  const handleStart = async () => {
    if (starting) return;
    if (
      !startDate ||
      !endDate ||
      !parseDateParts(startDate) ||
      !parseDateParts(endDate) ||
      startDate > endDate
    ) {
      toast.add({ type: 'warning', title: '请选择正确的打标签日期范围' });
      return;
    }
    setStarting(true);
    try {
      const result = await startPicTagging({
        provider: provider.provider,
        startDate,
        endDate,
      });
      setJob(result.data);
      setPollKey((value) => value + 1);
      toast.add({
        type: 'success',
        title: `已开始为 ${provider.providerName} 的合集打标签`,
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setStarting(false);
    }
  };

  return (
    <Modal
      visible
      title={`打标签 · ${provider.providerName}`}
      centered
      width="min(92vw, 560px)"
      okText="开始打标签"
      cancelText="关闭"
      confirmLoading={starting}
      okButtonProps={{ disabled: targetJobRunning }}
      onCancel={onClose}
      onOk={() => void handleStart()}
    >
      <Stack spacing={16}>
        <Typography.Text type="tertiary" size="small">
          按合集处理：先将合集图片缓存到本地，再随机抽取最多 4 张发送给 AI
          提供商，标签会更新到合集全部图片记录上。
        </Typography.Text>

        <Space wrap>
          <Space vertical align="start" spacing={4}>
            <Typography.Text>开始日期</Typography.Text>
            <DatePicker
              type="date"
              format="yyyy-MM-dd"
              value={startDate}
              placeholder="选择开始日期"
              disabled={targetJobRunning}
              onChange={(_date, dateStr) =>
                setStartDate(typeof dateStr === 'string' ? dateStr : '')
              }
            />
          </Space>
          <Space vertical align="start" spacing={4}>
            <Typography.Text>结束日期</Typography.Text>
            <DatePicker
              type="date"
              format="yyyy-MM-dd"
              value={endDate}
              placeholder="选择结束日期"
              disabled={targetJobRunning}
              onChange={(_date, dateStr) =>
                setEndDate(typeof dateStr === 'string' ? dateStr : '')
              }
            />
          </Space>
        </Space>

        <Typography.Text type="tertiary" size="small">
          {previewDays > 0
            ? `将处理 ${startDate} ~ ${endDate}，共 ${previewDays} 天`
            : '日期范围无效'}
        </Typography.Text>

        {job ? (
          <>
            <Divider margin="4px 0" />
            <Stack spacing={8}>
              <Space wrap align="center">
                <Tag
                  color={
                    job.state === 'running'
                      ? 'blue'
                      : job.state === 'done'
                        ? 'green'
                        : 'red'
                  }
                >
                  {job.state === 'running'
                    ? '打标签中'
                    : job.state === 'done'
                      ? '已完成'
                      : '失败'}
                </Tag>
                <Typography.Text size="small">
                  合集 {job.processedFolders}/{job.totalFolders}
                </Typography.Text>
                <Typography.Text size="small">
                  成功 {job.taggedFolders}
                </Typography.Text>
                <Typography.Text size="small">
                  失败 {job.failedFolders}
                </Typography.Text>
              </Space>
              <Progress
                percent={targetJobPercent}
                showInfo={false}
                size="small"
                aria-label="打标签进度"
              />
              {job.currentFolder || job.currentStep ? (
                <Typography.Text type="tertiary" size="small">
                  {job.currentStep ? `${job.currentStep}：` : ''}
                  {job.currentFolder ?? ''}
                </Typography.Text>
              ) : null}
              {job.error ? (
                <Typography.Text type="danger" size="small">
                  错误：{job.error}
                </Typography.Text>
              ) : null}
            </Stack>
          </>
        ) : null}
      </Stack>
    </Modal>
  );
}
