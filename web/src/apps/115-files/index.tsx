import Card from '@douyinfe/semi-ui/lib/es/card';
import Table from '@douyinfe/semi-ui/lib/es/table';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { useCallback, useState } from 'react';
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

const ROW_HEIGHT = 64;
const TABLE_HEIGHT_OFFSET = 201;

function File115() {
  const [searchParams] = useSearchParams();
  const cid = searchParams.get('path') ?? ROOT_ENTRY.cid;
  const { items, breadcrumbs, isLoading, hasError, refresh, loadMore } =
    use115FileList(cid);
  const { navigate, activate } = useFileActivation();
  const { height, virtualized, resizeKey } = useVirtualizedTable({
    rowHeight: ROW_HEIGHT,
    heightOffset: TABLE_HEIGHT_OFFSET,
    itemCount: items.length,
    onLoadMore: loadMore,
  });
  const [selection, setSelection] = useState<{
    cid: string;
    resizeKey: number;
    items: ItemsType[];
  }>({ cid, resizeKey, items: [] });
  const [tableVersion, setTableVersion] = useState(0);
  const selectedItems =
    selection.cid === cid && selection.resizeKey === resizeKey
      ? selection.items
      : [];
  const handleRefresh = useCallback(() => {
    setSelection({ cid, resizeKey, items: [] });
    setTableVersion((current) => current + 1);
    refresh();
  }, [cid, refresh, resizeKey]);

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
    <main className={styles.page}>
      <Card>
        <FileBreadcrumb
          items={breadcrumbs}
          loading={isLoading}
          onRefresh={handleRefresh}
          onNavigate={(entry) => navigate(entry.cid)}
        />
        <Table<ItemsType>
          key={`${cid}-${tableVersion}-${resizeKey}`}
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
              setSelection({ cid, resizeKey, items: selectedRows ?? [] }),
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
        <SelectionActions
          key={selectedItems.map((item) => item.id).join(',')}
          selectedItems={selectedItems}
          refresh={handleRefresh}
        />
      ) : null}
    </main>
  );
}

export const FileList115 = withAuth(File115, {
  permission: 'file:read',
});
