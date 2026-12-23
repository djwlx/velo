import { useMemo, useState } from 'react';
import { DatePicker, Modal, Space, Typography } from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import { startPicTagging } from '@/services/integration';
import type { PicProviderRow } from '@/services/integration';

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
      await startPicTagging({
        provider: provider.provider,
        startDate,
        endDate,
      });
      toast.add({
        type: 'success',
        title: `已开始为 ${provider.providerName} 的合集打标签`,
      });
      onClose();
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
      </Stack>
    </Modal>
  );
}
