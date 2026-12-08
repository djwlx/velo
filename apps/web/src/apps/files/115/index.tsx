import { Card, Table } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';
import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'wouter';

import {
  FileName,
  isPreviewableFileName,
} from '@/apps/files/components/file-name';
import { FileBreadcrumb } from '@/apps/files/components/file-breadcrumb';
import { LoadMore } from '@/apps/files/components/load-more';
import { useFileList } from '@/apps/files/useFileList';
import { withAuth } from '@/components/permission';
import { cacheVideos, getFileList } from '@/services/pan115';
import { formatFileSize } from '@/utils/file';
import { getFileDirectoryLocation } from '../utils';
import { CacheButton } from './components/CacheButton';
import { DeleteButton } from './components/DeleteButton';
import type { ItemsType } from './types';
import {
  PAGE_SIZE,
  ROOT_ENTRY,
  downloadFile,
  isVideoFileName,
  previewFile,
  toBreadcrumbs,
} from './utils';

function FileList115() {
  const [searchParams] = useSearchParams();
  const [, setLocation] = useLocation();
  const cid = searchParams.get('path') ?? ROOT_ENTRY.cid;

  const navigate = useCallback(
    (nextCid: string) => {
      setLocation(getFileDirectoryLocation('115', nextCid));
    },
    [setLocation]
  );

  const openVideo = useCallback(
    (item: ItemsType) => {
      if (!item.pickCode) return;
      const query = new URLSearchParams({
        type: '115',
        id: item.pickCode,
        name: item.name,
      });
      const currentCid = searchParams.get('path');
      if (currentCid && /^\d+$/.test(currentCid)) query.set('path', currentCid);
      setLocation(`/video?${query.toString()}`);
    },
    [searchParams, setLocation]
  );

  const activate = useCallback(
    (item: ItemsType) => {
      if (item.isDir) {
        navigate(item.cid ?? ROOT_ENTRY.cid);
        return;
      }
      if (!item.pickCode) return;
      if (isVideoFileName(item.name)) openVideo(item);
      else if (isPreviewableFileName(item.name)) previewFile(item.pickCode);
      else downloadFile(item.pickCode, item.name);
    },
    [navigate, openVideo]
  );

  const loadPage = useCallback(
    async ({ cid, page, pageSize }: { cid: string; page: number; pageSize: number }) => {
      const res = await getFileList({ cid, page, pageSize });
      return {
        items: res.data.items.map<ItemsType>((item) => ({
          id: item.id,
          name: item.name,
          isDir: item.isDirectory,
          cid: item.cid,
          size: item.size,
          pickCode: item.pickCode,
        })),
        page: res.data.page,
        total: res.data.total,
        path: toBreadcrumbs(res.data.path),
      };
    },
    []
  );

  const {
    items,
    breadcrumbs,
    isLoading,
    isLoadingMore,
    hasMore,
    hasError,
    selectedItems,
    selectedKeys,
    refresh,
    loadMore,
    handleSelectChange,
    handleSelectAll,
  } = useFileList({
    cid,
    loadPage,
    pageSize: PAGE_SIZE,
    getKey: (item) => item.id,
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
          onNavigate={(entry) =>
            entry.cid === '/' ? setLocation('/files') : navigate(entry.cid)
          }
        />
        <Table<ItemsType>
          bordered={false}
          dataSource={items}
          columns={columns}
          rowKey="id"
          loading={isLoading}
          pagination={false}
          empty={hasError ? '文件列表加载失败，请刷新重试' : '文件夹为空'}
          footer={
            <LoadMore
              hasMore={hasMore}
              loading={isLoadingMore}
              onLoad={loadMore}
            />
          }
          rowSelection={{
            selectedRowKeys: selectedKeys,
            onSelect: (record, selected) => {
              if (record) handleSelectChange(record, Boolean(selected));
            },
            onSelectAll: (selected, selectedRows) =>
              handleSelectAll(Boolean(selected), selectedRows),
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
      {selectedItems.size > 0 ? (
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center', gap: 8 }}>
          <span>已选 {selectedItems.size} 项</span>
          <SelectionActions
            selectedItems={[...selectedItems.values()]}
            refresh={refresh}
          />
        </div>
      ) : null}
    </main>
  );
}

function SelectionActions({
  selectedItems,
  refresh,
}: {
  selectedItems: ItemsType[];
  refresh: () => void;
}) {
  const allFolders = selectedItems.every(
    (item) => item.isDir && item.cid && /^\d+$/.test(item.cid)
  );
  const cids = allFolders ? selectedItems.map((item) => item.cid ?? '') : [];
  const selectionKey = cids.join(',');

  return (
    <>
      {allFolders ? (
        <>
          <CacheButton key={`pic-${selectionKey}`} cids={cids} />
          <CacheButton
            key={`video-${selectionKey}`}
            cids={cids}
            label="缓存视频"
            cache={cacheVideos}
          />
        </>
      ) : null}
      <DeleteButton items={selectedItems} onDeleted={refresh} />
    </>
  );
}

export default withAuth(FileList115, { permission: 'file:read' });
