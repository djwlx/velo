import { Modal } from '@douyinfe/semi-ui';

export function TrashFoldersModal({
  visible,
  selectedCount,
  loading,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  selectedCount: number;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      visible={visible}
      title="放入废纸篓"
      centered
      okText="放入废纸篓"
      cancelText="取消"
      confirmLoading={loading}
      okButtonProps={{ type: 'danger' }}
      onCancel={onCancel}
      onOk={onConfirm}
    >
      确定将选中的 {selectedCount}{' '}
      个合集放入废纸篓吗？图片记录仍会保留在数据库中，但不会再出现在随机图片和外部图库中。
    </Modal>
  );
}
