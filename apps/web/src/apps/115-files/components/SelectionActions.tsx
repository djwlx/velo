import { useState } from 'react';
import {
  IconDelete,
  IconLoading,
  IconServer,
  IconVideo,
} from '@douyinfe/semi-icons';
import { FloatButtonGroup, Modal } from '@douyinfe/semi-ui';

import type { SemiIconComponent } from '@/lib/semi-icon';
import { toast } from '@/lib/toast';
import { cachePics, cacheVideos, delete115Files } from '@/services/pan115';

import type { ItemsType } from '../types';

type CacheStatus = 'idle' | 'loading' | 'done' | 'error';
type CacheTarget = 'pics' | 'videos';

const CACHE_LABELS: Record<Exclude<CacheStatus, 'idle'>, string> = {
  loading: '提交中',
  done: '已开始',
  error: '重试',
};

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
  const cids = allFolders ? selectedItems.map((item) => item.cid ?? '') : [];

  const runCache = async (target: CacheTarget) => {
    if (!cids.length) return;

    setCacheStatus((current) => ({ ...current, [target]: 'loading' }));
    try {
      await (target === 'pics' ? cachePics(cids) : cacheVideos(cids));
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

  const cacheItem = (
    target: CacheTarget,
    label: string,
    Icon: SemiIconComponent
  ) => {
    const status = cacheStatus[target];
    return {
      value: target,
      icon: status === 'loading' ? <IconLoading spin /> : <Icon />,
      content: status === 'idle' ? label : CACHE_LABELS[status],
      disabled: cids.length === 0 || status === 'loading' || status === 'done',
    };
  };

  return (
    <>
      <FloatButtonGroup
        items={[
          {
            value: 'count',
            content: `已选 ${selectedItems.length} 项`,
            disabled: true,
          },
          ...(allFolders
            ? [
                cacheItem('pics', '缓存图片', IconServer),
                cacheItem('videos', '缓存视频', IconVideo),
              ]
            : []),
          { value: 'delete', icon: <IconDelete />, content: '删除' },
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
