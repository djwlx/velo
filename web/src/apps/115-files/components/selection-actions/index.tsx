import { useState } from 'react';
import {
  IconAlertCircle,
  IconDelete,
  IconLoading,
  IconTickCircle,
  IconVideo,
  IconImage,
} from '@douyinfe/semi-icons';
import { FloatButtonGroup, Modal } from '@douyinfe/semi-ui';

import type { SemiIconComponent } from '@/lib/semi-icon';
import { toast } from '@/lib/toast';
import { cachePics, cacheVideos, delete115Files } from '@/services/pan115';

import type { ItemsType } from '../../types';
import styles from './index.module.scss';

type CacheStatus = 'idle' | 'loading' | 'done' | 'error';
type CacheTarget = 'pics' | 'videos';

export function SelectionActions({
  selectedItems,
  refresh,
}: {
  selectedItems: ItemsType[];
  refresh: () => void;
}) {
  const [cacheStatus, setCacheStatus] = useState<
    Record<CacheTarget, CacheStatus>
  >({ pics: 'idle', videos: 'idle' });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const allFolders = selectedItems.every(
    (item) => item.isDir && item.cid && /^\d+$/.test(item.cid)
  );
  const directories = allFolders
    ? selectedItems.map((item) => ({
        cid: item.cid ?? '',
        name: item.name,
      }))
    : [];

  const runCache = async (target: CacheTarget) => {
    if (!directories.length) return;

    setCacheStatus((current) => ({ ...current, [target]: 'loading' }));
    try {
      await (target === 'pics'
        ? cachePics(directories)
        : cacheVideos(directories));
      setCacheStatus((current) => ({ ...current, [target]: 'done' }));
    } catch {
      setCacheStatus((current) => ({ ...current, [target]: 'error' }));
    }
  };

  const handleDelete = async () => {
    if (!selectedItems.length || deleting) return;

    const ids = selectedItems.map((item) => item.id);
    const pickCodes = selectedItems.flatMap((item) =>
      item.pickCode ? [item.pickCode] : []
    );
    const deleteCids = selectedItems.flatMap((item) =>
      item.isDir && item.cid ? [item.cid] : []
    );

    setDeleting(true);
    try {
      await delete115Files({ ids, pickCodes, cids: deleteCids });
      toast.add({ type: 'success', title: '删除成功' });
      setDeleteOpen(false);
      refresh();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setDeleting(false);
    }
  };

  /** 缓存按钮只保留图标，用图标区分状态：加载中 / 成功 / 失败（失败可点击重试） */
  const cacheIcon = (target: CacheTarget, Icon: SemiIconComponent) => {
    const status = cacheStatus[target];
    if (status === 'loading') return <IconLoading spin />;
    if (status === 'done') return <IconTickCircle />;
    if (status === 'error') return <IconAlertCircle />;
    return <Icon />;
  };

  const cacheItem = (target: CacheTarget, Icon: SemiIconComponent) => {
    const status = cacheStatus[target];
    return {
      value: target,
      icon: cacheIcon(target, Icon),
      disabled:
        directories.length === 0 || status === 'loading' || status === 'done',
    };
  };

  const cacheItems = allFolders
    ? [cacheItem('pics', IconImage), cacheItem('videos', IconVideo)]
    : [];

  return (
    <>
      <FloatButtonGroup
        className={styles.group}
        items={[
          {
            value: 'count',
            content: String(selectedItems.length),
            disabled: true,
          },
          ...cacheItems,
          { value: 'delete', icon: <IconDelete /> },
        ]}
        onClick={(value) => {
          if (value === 'pics') void runCache('pics');
          else if (value === 'videos') void runCache('videos');
          else if (value === 'delete') setDeleteOpen(true);
        }}
      />

      <Modal
        visible={deleteOpen}
        title="删除文件"
        centered
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleteOpen(false)}
        onOk={() => void handleDelete()}
      >
        确定要删除选中的 {selectedItems.length} 项吗？删除后将从 115
        网盘中移除。
      </Modal>
    </>
  );
}
