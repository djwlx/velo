import { IconDelete, IconEdit,IconPlus } from '@douyinfe/semi-icons';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Card from '@douyinfe/semi-ui/lib/es/card';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Table from '@douyinfe/semi-ui/lib/es/table';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { useState } from 'react';

import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { listPermissions } from '@/services/permission';
import { deleteRole, listRoles } from '@/services/role';
import type { RoleDetail } from '@/services/role/types';
import { RoleFormDialog } from './components/RoleFormDialog';
import { ADMIN_ROLE } from './types';

import styles from './index.module.scss';

function RoleManagement() {
  const { data, loading, refetch } = useRequestQuery(listRoles);
  const { data: permissionsData } = useRequestQuery(listPermissions);
  const [formOpen, setFormOpen] = useState(false);
  const [formRole, setFormRole] = useState<RoleDetail | null>(null);
  const [deleting, setDeleting] = useState<RoleDetail | null>(null);

  const roles = data?.data.list ?? [];
  const permissions = permissionsData?.data.list ?? [];
  const permissionNames = new Map(
    permissions.map((item) => [item.code, item.name])
  );

  const openCreate = () => {
    setFormRole(null);
    setFormOpen(true);
  };

  const openEdit = (role: RoleDetail) => {
    setFormRole(role);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteRole(deleting.id);
    } catch {
      return;
    }
    toast.add({ type: 'success', title: '删除成功' });
    setDeleting(null);
    void refetch();
  };

  const columns: ColumnProps<RoleDetail>[] = [
    {
      key: 'name',
      dataIndex: 'name',
      title: '角色',
      render: (_value, item) => (
        <div className={styles.userCell}>
          <span className={styles.name}>{item.name}</span>
          <span className={styles.subtle}>{item.code}</span>
        </div>
      ),
    },
    {
      key: 'permissionCodes',
      dataIndex: 'permissionCodes',
      title: '权限',
      render: (_value, item) =>
        item.permissionCodes.length === 0 ? (
          <span>-</span>
        ) : (
          <div className={styles.tags}>
            {item.permissionCodes.map((code) => (
              <Tag key={code} color="white">
                {permissionNames.get(code) ?? code}
              </Tag>
            ))}
          </div>
        ),
    },
    {
      key: 'userCount',
      dataIndex: 'userCount',
      title: '用户数',
      width: 100,
    },
    {
      key: 'actions',
      title: '操作',
      width: 120,
      render: (_value, item) =>
        item.code === ADMIN_ROLE ? (
          <Tag color="white">内置</Tag>
        ) : (
          <div className={styles.rowActions}>
            <Button
              theme="borderless"
              type="tertiary"
              icon={<IconEdit />}
              aria-label="编辑"
              onClick={() => openEdit(item)}
            />
            <Button
              theme="borderless"
              type="tertiary"
              icon={<IconDelete />}
              aria-label="删除"
              onClick={() => setDeleting(item)}
            />
          </div>
        ),
    },
  ];

  return (
    <Card bordered={false} title="角色管理">
      <Button icon={<IconPlus />} onClick={openCreate}>
        新增角色
      </Button>
      <Table<RoleDetail>
        bordered={false}
        dataSource={roles}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={false}
      />
      <RoleFormDialog
        key={formRole?.id ?? 'create'}
        open={formOpen}
        onOpenChange={setFormOpen}
        role={formRole}
        permissions={permissions}
        onSaved={() => void refetch()}
      />

      <Modal
        visible={deleting !== null}
        title="删除角色"
        centered
        okText="删除"
        cancelText="取消"
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleting(null)}
        onOk={() => void handleDelete()}
      >
        确定要删除「{deleting?.name ?? ''}」吗？此操作不可撤销。
      </Modal>
    </Card>
  );
}

export default withAuth(RoleManagement);
