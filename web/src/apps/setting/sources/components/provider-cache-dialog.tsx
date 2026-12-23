import { useState } from 'react';
import {
  Descriptions,
  InputNumber,
  Modal,
  Space,
  Typography,
} from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import { startPicProviderCache } from '@/services/integration';
import type {
  PicProviderCacheStats,
  PicProviderRow,
} from '@/services/integration';

import { Stack } from '@/components/stack';

const DEFAULT_CACHE_LIMIT = 100;
const MAX_CACHE_LIMIT = 1000;

export function ProviderCacheDialog({
  provider,
  stats,
  onClose,
}: {
  provider: PicProviderRow;
  stats?: PicProviderCacheStats;
  onClose: () => void;
}) {
  const [limit, setLimit] = useState(DEFAULT_CACHE_LIMIT);
  const [startingCache, setStartingCache] = useState(false);

  const handleStartCache = async () => {
    if (startingCache) return;
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > MAX_CACHE_LIMIT
    ) {
      toast.add({
        type: 'warning',
        title: `缓存系列数需为 1 到 ${MAX_CACHE_LIMIT} 的整数`,
      });
      return;
    }

    setStartingCache(true);
    try {
      await startPicProviderCache({
        provider: provider.provider,
        limit,
      });
      toast.add({
        type: 'success',
        title: `已开始缓存 ${provider.providerName}`,
      });
      onClose();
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
      onCancel={onClose}
      onOk={() => void handleStartCache()}
    >
      <Stack spacing={16}>
        <Descriptions
          column={1}
          data={[
            {
              key: '已缓存系列',
              value: `${stats?.seriesCount ?? 0} 个`,
            },
            {
              key: '图片条数',
              value: `${stats?.itemCount ?? 0} 条`,
            },
            {
              key: '本地缓存图片',
              value: `${stats?.localCount ?? 0} 条`,
            },
          ]}
        />

        <Space vertical align="start" spacing={4}>
          <Typography.Text>向后缓存系列数</Typography.Text>
          <InputNumber
            min={1}
            max={MAX_CACHE_LIMIT}
            precision={0}
            value={limit}
            onChange={(value) => {
              const parsed =
                typeof value === 'number' ? value : Number(value);
              if (Number.isSafeInteger(parsed)) setLimit(parsed);
            }}
          />
        </Space>

        <Typography.Text type="tertiary" size="small">
          按系列缓存：从该图源的最新内容开始依次向后获取，每个系列会写入其中全部图片。
        </Typography.Text>
      </Stack>
    </Modal>
  );
}
