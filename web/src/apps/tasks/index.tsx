import { useEffect, useState } from 'react';
import {
  IconDelete,
  IconListView,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import {
  Button,
  Modal,
  Pagination,
  Select,
  Space,
  Table,
  Typography,
} from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import { deleteTasks } from '@/services/task';
import type { TaskRecord, TaskStatus } from '@/services/task';

import { TaskDetailPanel } from './components/task-detail';
import { TaskStatsPanel } from './components/task-stats';
import { TaskStatusTag } from './components/task-status-tag';
import { useTaskList } from './hooks/useTaskList';
import {
  formatDateTime,
  formatDuration,
  TASK_STATUS_OPTIONS,
  TASK_TYPE_OPTIONS,
  taskTypeLabel,
} from './utils';
import styles from './index.module.scss';

const PAGE_SIZE_OPTIONS = [20, 50, 100];
const DEFAULT_PAGE_SIZE = 20;

function TasksPage() {
  const [statusFilter, setStatusFilter] = useState<TaskStatus | undefined>();
  const [typeFilter, setTypeFilter] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { data, stats, loading, error, refresh } = useTaskList(
    statusFilter,
    typeFilter,
    page,
    pageSize
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  useEffect(() => {
    if (!data) return;
    const visibleIds = new Set(data.items.map((item) => item.id));
    setSelectedIds((current) => {
      const next = current.filter((id) => visibleIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [data]);

  const columns: ColumnProps<TaskRecord>[] = [
    {
      title: '任务名称',
      dataIndex: 'title',
      render: (_value, record) => (
        <Typography.Text
          strong
          ellipsis={{ showTooltip: true }}
          className={styles.singleLine}
        >
          {record.title}
        </Typography.Text>
      ),
    },
    {
      title: '任务类型',
      dataIndex: 'type',
      width: 140,
      render: (_value, record) => (
        <Typography.Text
          type="tertiary"
          size="small"
          className={styles.singleLine}
        >
          {taskTypeLabel(record.type)}
        </Typography.Text>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (_value, record) => <TaskStatusTag status={record.status} />,
    },
    {
      title: '开始时间',
      dataIndex: 'startedAt',
      width: 170,
      render: (_value, record) => (
        <Typography.Text size="small" className={styles.singleLine}>
          {formatDateTime(record.startedAt)}
        </Typography.Text>
      ),
    },
    {
      title: '结束时间',
      dataIndex: 'finishedAt',
      width: 170,
      render: (_value, record) => (
        <Typography.Text size="small" className={styles.singleLine}>
          {formatDateTime(record.finishedAt)}
        </Typography.Text>
      ),
    },
    {
      title: '耗时',
      dataIndex: 'duration',
      width: 120,
      render: (_value, record) => (
        <Typography.Text size="small" className={styles.singleLine}>
          {record.startedAt
            ? formatDuration(record.startedAt, record.finishedAt ?? Date.now())
            : '-'}
        </Typography.Text>
      ),
    },
  ];

  const handleStatusChange = (value: unknown) => {
    const next =
      typeof value === 'string' && value ? (value as TaskStatus) : undefined;
    setStatusFilter(next);
    setPage(1);
    setSelectedIds([]);
  };

  const handleTypeChange = (value: unknown) => {
    setTypeFilter(typeof value === 'string' && value ? value : undefined);
    setPage(1);
    setSelectedIds([]);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    setSelectedIds([]);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
    setSelectedIds([]);
  };

  const handleDeleteSelected = async () => {
    if (!selectedIds.length || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteTasks(selectedIds);
      toast.add({
        type: 'success',
        title: `已删除 ${result.data.deleted} 个任务`,
      });
      setSelectedIds([]);
      setDeleteOpen(false);
      refresh();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.heading}>
          <IconListView size="large" aria-hidden="true" />
          <div>
            <h1>任务管理</h1>
            <p>
              查看图片缓存、打标签、本地下载与 115
              缓存等后台任务的执行状态和进度
            </p>
          </div>
        </div>
        <Space wrap>
          <Select
            className={styles.statusFilter}
            value={statusFilter ?? ''}
            optionList={TASK_STATUS_OPTIONS}
            insetLabel="状态"
            onChange={handleStatusChange}
          />
          <Select
            className={styles.typeFilter}
            value={typeFilter ?? ''}
            optionList={TASK_TYPE_OPTIONS}
            insetLabel="任务类型"
            onChange={handleTypeChange}
          />
          <Button
            theme="solid"
            type="danger"
            icon={<IconDelete />}
            disabled={!selectedIds.length || deleting}
            onClick={() => setDeleteOpen(true)}
          >
            删除{selectedIds.length ? ` (${selectedIds.length})` : ''}
          </Button>
          <Button
            icon={<IconRefresh spin={loading} />}
            disabled={loading}
            onClick={refresh}
          >
            刷新
          </Button>
        </Space>
      </header>

      <TaskStatsPanel stats={stats} />

      {error ? (
        <div className={styles.errorState} role="alert">
          <p>{error}</p>
          <Button onClick={refresh}>重新加载</Button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className={styles.loadingState} aria-label="加载中">
          <IconLoading spin size="large" />
        </div>
      ) : null}

      {data && !error && !items.length && !loading ? (
        <div className={styles.emptyState}>
          <IconListView size="large" aria-hidden="true" />
          <p>暂无符合条件的任务</p>
          <p className={styles.emptyHint}>
            开始缓存、打标签或下载后，任务会出现在这里。
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <section className={styles.tableSection} aria-busy={loading}>
          <Table<TaskRecord>
            rowKey="id"
            columns={columns}
            dataSource={items}
            pagination={false}
            hideExpandedColumn={false}
            loading={loading && !data}
            rowSelection={{
              selectedRowKeys: selectedIds,
              onChange: (_selectedKeys, selectedRows) =>
                setSelectedIds((selectedRows ?? []).map((row) => row.id)),
            }}
            expandedRowRender={(record) =>
              record ? <TaskDetailPanel task={record} /> : null
            }
          />
        </section>
      ) : null}

      {data && total > 0 ? (
        <div className={styles.paginationRow}>
          <Pagination
            currentPage={page}
            pageSize={pageSize}
            total={total}
            showTotal
            showSizeChanger
            pageSizeOpts={PAGE_SIZE_OPTIONS}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      ) : null}

      <Modal
        visible={deleteOpen}
        title="删除任务"
        centered
        width="min(92vw, 420px)"
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleteOpen(false)}
        onOk={() => void handleDeleteSelected()}
      >
        确定删除选中的 {selectedIds.length} 个任务吗？删除后不可恢复。
      </Modal>
    </main>
  );
}

export default withAuth(TasksPage, { permission: 'admin' });
