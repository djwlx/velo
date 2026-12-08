import { IconDelete, IconEdit, IconPlus } from '@douyinfe/semi-icons';
import { Button, Card, Modal, Table, Tag } from '@douyinfe/semi-ui';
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
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontWeight: 500 }}>{item.name}</span>
          <span style={{ fontSize: 12, color: 'var(--semi-color-text-2)' }}>
            {item.code}
          </span>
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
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
          <div style={{ display: 'flex', gap: 4 }}>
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
    <main>
      <Card>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '16px 16px 0',
          }}
        >
          <h3 style={{ margin: 0 }}>角色管理</h3>
          <Button icon={<IconPlus />} onClick={openCreate}>
            新增角色
          </Button>
        </div>
        <Table<RoleDetail>
          bordered={false}
          dataSource={roles}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
        />
      </Card>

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
    </main>
  );
}

export default withAuth(RoleManagement);
