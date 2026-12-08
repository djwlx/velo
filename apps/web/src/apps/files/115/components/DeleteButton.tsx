import { IconDelete } from '@douyinfe/semi-icons';
import { useState } from 'react';

import { Button, Modal } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import { delete115Files } from '@/services/pan115';
import type { ItemsType } from '../types';

export interface DeleteButtonProps {
  items: readonly ItemsType[];
  onDeleted?: () => void;
}

export function DeleteButton({ items, onDeleted }: DeleteButtonProps) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const ids = items.map((item) => item.id);
  const pickCodes = items.flatMap((item) =>
    item.pickCode ? [item.pickCode] : []
  );
  const cids = items.flatMap((item) =>
    item.isDir && item.cid ? [item.cid] : []
  );

  const handleDelete = async () => {
    if (!ids.length || deleting) return;

    setDeleting(true);
    try {
      await delete115Files({ ids, pickCodes, cids });
      toast.add({ type: 'success', title: '删除成功' });
      setOpen(false);
      onDeleted?.();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Button
        type="danger"
        size="small"
        disabled={!items.length}
        icon={<IconDelete />}
        onClick={() => setOpen(true)}
      >
        删除
      </Button>

      <Modal
        visible={open}
        title="删除文件"
        centered
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setOpen(false)}
        onOk={() => void handleDelete()}
      >
        确定要删除选中的 {items.length} 项吗？删除后将从 115 网盘中移除。
      </Modal>
    </>
  );
}
