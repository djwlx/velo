import { useState } from 'react';
import {
  InputNumber,
  Modal,
  RadioGroup,
  Space,
  Typography,
} from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import { cleanupPicCache } from '@/services/integration';
import type {
  PicCacheCleanupMode,
  PicProviderRow,
} from '@/services/integration';
import { Stack } from '@/components/stack';

const CLEANUP_OPTIONS = [
  { label: '清理全部', value: 'all' },
  { label: '保留最近天数', value: 'keepRecentDays' },
];

export function CacheCleanupModal({
  provider,
  onClose,
  onCleaned,
}: {
  provider?: PicProviderRow | null;
  onClose: () => void;
  onCleaned: () => void;
}) {
  const [mode, setMode] = useState<PicCacheCleanupMode>('all');
  const [days, setDays] = useState(7);
  const [cleaning, setCleaning] = useState(false);

  const providerName = provider?.providerName;
  const targetLabel = providerName ? `${providerName} ` : '全部提供方';

  const handleCleanup = async () => {
    if (cleaning) return;
    setCleaning(true);
    try {
      const result = await cleanupPicCache({
        mode,
        ...(mode === 'keepRecentDays' ? { days } : {}),
        ...(provider ? { provider: provider.provider } : {}),
      });
      toast.add({
        type: 'success',
        title: `已清理 ${result.data.deletedCount} 条缓存记录，删除 ${result.data.deletedFiles} 个本地文件`,
      });
      onCleaned();
      onClose();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setCleaning(false);
    }
  };

  return (
    <Modal
      visible
      title={
        providerName ? `清理外部缓存 · ${providerName}` : '清理全部外部缓存'
      }
      centered
      width="min(92vw, 448px)"
      okText="清理"
      cancelText="取消"
      confirmLoading={cleaning}
      okButtonProps={{ type: 'danger' }}
      onCancel={onClose}
      onOk={() => void handleCleanup()}
    >
      <Stack spacing={16}>
        <RadioGroup
          type="button"
          value={mode}
          options={CLEANUP_OPTIONS}
          aria-label="清理方式"
          onChange={(event) =>
            setMode(String(event.target.value) as PicCacheCleanupMode)
          }
        />
        {mode === 'keepRecentDays' ? (
          <Space>
            <Typography.Text>保留最近天数</Typography.Text>
            <InputNumber
              min={1}
              max={3650}
              precision={0}
              value={days}
              onChange={(value) => {
                const parsed =
                  typeof value === 'number' ? value : Number(value);
                if (
                  Number.isSafeInteger(parsed) &&
                  parsed >= 1 &&
                  parsed <= 3650
                ) {
                  setDays(parsed);
                }
              }}
            />
          </Space>
        ) : null}
        <Typography.Text type="tertiary" size="small">
          {mode === 'all'
            ? `将删除 ${targetLabel}全部缓存记录、对应本地文件，并清空日期覆盖范围。`
            : `将删除 ${targetLabel}${days} 天以前的缓存记录和本地文件，保留最近 ${days} 天。`}
        </Typography.Text>
      </Stack>
    </Modal>
  );
}
