import { useState } from 'react';
import { Button, Card, Space } from '@douyinfe/semi-ui';

import { CacheCleanupModal } from './cache-cleanup-modal';

export function CacheCleanupCard({
  totalCached,
  onCleaned,
}: {
  totalCached: number;
  onCleaned: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Card bordered={false} title="外部缓存管理">
        <Space wrap>
          <span>当前已缓存 {totalCached} 条外部图片记录</span>
          <Button type="danger" onClick={() => setOpen(true)}>
            清理全部缓存
          </Button>
        </Space>
      </Card>

      {open ? (
        <CacheCleanupModal
          onClose={() => setOpen(false)}
          onCleaned={onCleaned}
        />
      ) : null}
    </>
  );
}
