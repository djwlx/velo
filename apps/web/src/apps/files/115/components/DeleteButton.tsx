import { LoaderCircle, Trash2 } from 'lucide-react';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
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
        variant="destructive"
        size="sm"
        disabled={!items.length}
        onClick={() => setOpen(true)}
      >
        <Trash2 data-icon="inline-start" />
        删除
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除文件</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除选中的 {items.length} 项吗？删除后将从 115 网盘中移除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleDelete()}
            >
              {deleting ? (
                <LoaderCircle
                  className="animate-spin"
                  data-icon="inline-start"
                />
              ) : null}
              {deleting ? '删除中' : '删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
