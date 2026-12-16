import { useState } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Card from '@douyinfe/semi-ui/lib/es/card';
import Descriptions from '@douyinfe/semi-ui/lib/es/descriptions';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Space from '@douyinfe/semi-ui/lib/es/space';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { clearPics, clearVideos, get115CacheStats } from '@/services/pan115';

import styles from './index.module.scss';

type ClearTarget = 'pic' | 'video';

const CLEAR_LABELS: Record<ClearTarget, string> = {
  pic: '缓存图片',
  video: '缓存视频',
};

function AdminDashboardPage() {
  const { data, refetch } = useRequestQuery(get115CacheStats);
  const stats = data?.data;
  const [clearTarget, setClearTarget] = useState<ClearTarget>('pic');
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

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

  const dashboard = [
    { key: '缓存图片数量', value: stats?.cachedRandomPicCount ?? '-' },
    { key: '缓存视频数量', value: stats?.cachedRandomVideoCount ?? '-' },
  ];

  const clearLabel = CLEAR_LABELS[clearTarget];

  return (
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
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });
