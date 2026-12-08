import { Card, Table } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { useState } from 'react';
import { useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { useVirtualizedTable } from './hooks/useVirtualizedTable';
import { formatFileSize } from '@/utils/file';

import { FileBreadcrumb } from './components/file-breadcrumb';
import { FileName } from './components/file-name';
import { SelectionActions } from './components/SelectionActions';
import type { ItemsType } from './types';
import { use115FileList } from './hooks/use115FileList';
import { useFileActivation } from './hooks/useFileActivation';
import { ROOT_ENTRY } from './utils';
import styles from './index.module.scss';

const ROW_HEIGHT = 59;
const TABLE_HEIGHT_OFFSET = 201;

function FileList115() {
  const [searchParams] = useSearchParams();
  const cid = searchParams.get('path') ?? ROOT_ENTRY.cid;
  const { items, breadcrumbs, isLoading, hasError, refresh, loadMore } =
    use115FileList(cid);
  const { navigate, activate } = useFileActivation();
  const [selection, setSelection] = useState<{
    cid: string;
    items: ItemsType[];
  }>({ cid, items: [] });
  const selectedItems = selection.cid === cid ? selection.items : [];
  const { height, virtualized } = useVirtualizedTable({
    rowHeight: ROW_HEIGHT,
    heightOffset: TABLE_HEIGHT_OFFSET,
    itemCount: items.length,
    onLoadMore: loadMore,
  });

  const columns: ColumnProps<ItemsType>[] = [
    {
      key: 'name',
      dataIndex: 'name',
      title: '名称',
      render: (_value, item) => (
        <FileName
          name={item.name}
          isDirectory={item.isDir}
          onActivate={
            item.isDir || item.pickCode ? () => activate(item) : undefined
          }
        />
      ),
    },
    {
      key: 'size',
      dataIndex: 'size',
      title: '大小',
      width: 120,
      render: (value, item) => (value ? formatFileSize(item.size) : '-'),
    },
  ];

  return (
    <main>
      <Card>
        <FileBreadcrumb
          items={breadcrumbs}
          loading={isLoading}
          onRefresh={refresh}
          onNavigate={(entry) => navigate(entry.cid)}
        />
        <Table<ItemsType>
          key={cid}
          dataSource={items}
          columns={columns}
          rowKey="id"
          loading={isLoading}
          pagination={false}
          scroll={{ y: height }}
          virtualized={virtualized}
          empty={hasError ? '文件列表加载失败，请刷新重试' : '文件夹为空'}
          rowSelection={{
            onChange: (_selectedKeys, selectedRows) =>
              setSelection({ cid, items: selectedRows ?? [] }),
          }}
          onRow={(item) => ({
            onClick: (event) => {
              if (!item) return;
              const target = event.target as HTMLElement;
              if (
                target.closest(
                  'a, button, input, [role="button"], [role="checkbox"]'
                )
              ) {
                return;
              }
              activate(item);
            },
          })}
        />
      </Card>
      {selectedItems.length > 0 ? (
        <div className={styles.selectionBar}>
          <span>已选 {selectedItems.length} 项</span>
          <SelectionActions selectedItems={selectedItems} refresh={refresh} />
        </div>
      ) : null}
    </main>
  );
}

export default withAuth(FileList115, { permission: 'file:read' });
