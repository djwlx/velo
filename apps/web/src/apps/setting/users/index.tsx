import { IconDelete, IconEdit, IconPlus } from '@douyinfe/semi-icons';
import { Button, Card, Input, Modal, Table, Tag } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { useCallback, useState } from 'react';

import { UserAvatar } from './components/UserAvatar';
import { withAuth } from '@/components/permission';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { toast } from '@/lib/toast';
import { listRoles } from '@/services/role';
import { deleteUser, listUsers } from '@/services/user';
import type { UserSummary } from '@/services/user/types';
import { UserFormDialog } from './components/UserFormDialog';

import styles from './index.module.scss';

const PAGE_SIZE = 20;

function UserManagement() {
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [formUserId, setFormUserId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<UserSummary | null>(null);

  const fetchUsers = useCallback(
    () => listUsers({ page, pageSize: PAGE_SIZE, keyword }),
    [page, keyword]
  );
  const { data, loading, refetch } = useRequestQuery(fetchUsers);
  const { data: rolesData } = useRequestQuery(listRoles);

  const users = data?.data.list ?? [];
  const total = data?.data.total ?? 0;
  const roles = rolesData?.data.list ?? [];

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setKeyword(searchInput.trim());
  };

  const openCreate = () => {
    setFormUserId(null);
    setFormOpen(true);
  };

  const openEdit = (id: number) => {
    setFormUserId(id);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteUser(deleting.id);
    } catch {
      return;
    }
    toast.add({ type: 'success', title: '删除成功' });
    const isLastItemOnPage = users.length === 1 && page > 1;
    setDeleting(null);
    if (isLastItemOnPage) setPage(page - 1);
    else void refetch();
  };

  const columns: ColumnProps<UserSummary>[] = [
    {
      key: 'nickname',
      dataIndex: 'nickname',
      title: '用户',
      render: (_value, item) => (
        <div className={styles.userCell}>
          <UserAvatar
            src={item.avatar ?? ''}
            alt={item.nickname || item.email}
            fallback={(item.nickname || item.email).slice(0, 2).toUpperCase()}
          />
          <div className={styles.userText}>
            <span className={styles.name}>{item.nickname || '-'}</span>
            <span className={styles.subtle}>{item.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'roles',
      dataIndex: 'roles',
      title: '角色',
      render: (_value, item) =>
        item.roles.length ? (
          <div className={styles.tags}>
            {item.roles.map((role) => (
              <Tag key={role.code} color="white">
                {role.name}
              </Tag>
            ))}
          </div>
        ) : (
          <span>-</span>
        ),
    },
    {
      key: 'status',
      dataIndex: 'status',
      title: '状态',
      render: (_value, item) => (
        <Tag color={item.status === 'active' ? 'grey' : 'white'}>
          {item.status === 'active' ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 120,
      render: (_value, item) => (
        <div className={styles.rowActions}>
          <Button
            theme="borderless"
            type="tertiary"
            icon={<IconEdit />}
            aria-label="编辑"
            onClick={() => openEdit(item.id)}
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
        <div className={styles.header}>
          <h3 className={styles.title}>用户管理</h3>
          <div className={styles.headerActions}>
            <form onSubmit={handleSearch}>
              <Input
                value={searchInput}
                onChange={(value) => setSearchInput(value)}
                placeholder="搜索邮箱或昵称"
              />
            </form>
            <Button icon={<IconPlus />} onClick={openCreate}>
              新增用户
            </Button>
          </div>
        </div>
        <Table<UserSummary>
          bordered={false}
          dataSource={users}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            currentPage: page,
            pageSize: PAGE_SIZE,
            total,
            showTotal: true,
            onPageChange: setPage,
          }}
        />
      </Card>

      <UserFormDialog
        key={formUserId ?? 'create'}
        open={formOpen}
        onOpenChange={setFormOpen}
        userId={formUserId}
        roles={roles}
        onSaved={() => void refetch()}
      />

      <Modal
        visible={deleting !== null}
        title="删除用户"
        centered
        okText="删除"
        cancelText="取消"
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleting(null)}
        onOk={() => void handleDelete()}
      >
        确定要删除「{deleting?.nickname || deleting?.email || ''}
        」吗？此操作不可撤销。
      </Modal>
    </main>
  );
}

export default withAuth(UserManagement);
