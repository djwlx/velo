import { useState } from 'react';
import {
  Button,
  Card,
  Divider,
  Modal,
  Row,
  Space,
  Typography,
} from '@douyinfe/semi-ui';

import { Stack } from '@/components/stack';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { clearPics, clearVideos, get115CacheStats } from '@/services/pan115';

import { CacheCleanupModal } from '../cache-cleanup-modal';
import styles from './index.module.scss';

type ClearTarget = 'pic' | 'video';

const CLEAR_LABELS: Record<ClearTarget, string> = {
  pic: '缓存图片',
  video: '缓存视频',
};

export function CachePanel({
  totalCached,
  onCleaned,
}: {
  totalCached: number;
  onCleaned: () => void;
}) {
  const { data, refetch } = useRequestQuery(get115CacheStats);
  const stats = data?.data;
  const [clearTarget, setClearTarget] = useState<ClearTarget>('pic');
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);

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

  const clearLabel = CLEAR_LABELS[clearTarget];

  return (
    <>
      <Stack spacing={16}>
        <Card title="缓存概览">
          <div className={styles.metrics}>
            <div className={styles.metric}>
              <Typography.Text type="tertiary" size="small">
                115 缓存图片
              </Typography.Text>
              <Typography.Title heading={4} className={styles.metricValue}>
                {stats?.cachedRandomPicCount ?? '-'}
              </Typography.Title>
              <Typography.Text type="tertiary" size="small">
                随机图片池
              </Typography.Text>
            </div>
            <div className={styles.metric}>
              <Typography.Text type="tertiary" size="small">
                115 缓存视频
              </Typography.Text>
              <Typography.Title heading={4} className={styles.metricValue}>
                {stats?.cachedRandomVideoCount ?? '-'}
              </Typography.Title>
              <Typography.Text type="tertiary" size="small">
                随机视频池
              </Typography.Text>
            </div>
            <div className={styles.metric}>
              <Typography.Text type="tertiary" size="small">
                外部图库缓存
              </Typography.Text>
              <Typography.Title heading={4} className={styles.metricValue}>
                {totalCached}
              </Typography.Title>
              <Typography.Text type="tertiary" size="small">
                已缓存的图片记录
              </Typography.Text>
            </div>
          </div>
        </Card>

        <Card title="清理缓存">
          <Stack spacing={12}>
            <Typography.Text type="tertiary">
              清理后不可恢复。清空 115
              缓存后，随机页面将取不到对应内容，直到重新缓存文件列表；清理外部图库缓存会同时删除本地文件。
            </Typography.Text>

            <div className={styles.cleanupList}>
              <Row
                type="flex"
                justify="space-between"
                align="middle"
                className={styles.cleanupRow}
              >
                <Space
                  vertical
                  align="start"
                  spacing={0}
                  className={styles.cleanupInfo}
                >
                  <Typography.Text strong>115 缓存图片</Typography.Text>
                  <Typography.Text type="tertiary" size="small">
                    当前 {stats?.cachedRandomPicCount ?? '-'} 条
                  </Typography.Text>
                </Space>
                <Button
                  theme="light"
                  type="danger"
                  onClick={() => openClear('pic')}
                >
                  清空
                </Button>
              </Row>
              <Divider margin="12px 0" />
              <Row
                type="flex"
                justify="space-between"
                align="middle"
                className={styles.cleanupRow}
              >
                <Space
                  vertical
                  align="start"
                  spacing={0}
                  className={styles.cleanupInfo}
                >
                  <Typography.Text strong>115 缓存视频</Typography.Text>
                  <Typography.Text type="tertiary" size="small">
                    当前 {stats?.cachedRandomVideoCount ?? '-'} 条
                  </Typography.Text>
                </Space>
                <Button
                  theme="light"
                  type="danger"
                  onClick={() => openClear('video')}
                >
                  清空
                </Button>
              </Row>
              <Divider margin="12px 0" />
              <Row
                type="flex"
                justify="space-between"
                align="middle"
                className={styles.cleanupRow}
              >
                <Space
                  vertical
                  align="start"
                  spacing={0}
                  className={styles.cleanupInfo}
                >
                  <Typography.Text strong>外部图库缓存</Typography.Text>
                  <Typography.Text type="tertiary" size="small">
                    当前 {totalCached} 条
                  </Typography.Text>
                </Space>
                <Button
                  theme="light"
                  type="danger"
                  onClick={() => setCleanupOpen(true)}
                >
                  清理
                </Button>
              </Row>
            </div>
          </Stack>
        </Card>
      </Stack>

      <Modal
        visible={clearOpen}
        title={`清空${clearLabel}`}
        centered
        width="min(92vw, 448px)"
        okText="清空"
        cancelText="取消"
        confirmLoading={clearing}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setClearOpen(false)}
        onOk={() => void handleClear()}
      >
        确定要清空全部{clearLabel}
        吗？清空后随机页面将取不到内容，直到重新缓存文件列表。
      </Modal>

      {cleanupOpen ? (
        <CacheCleanupModal
          onClose={() => setCleanupOpen(false)}
          onCleaned={onCleaned}
        />
      ) : null}
    </>
  );
}
