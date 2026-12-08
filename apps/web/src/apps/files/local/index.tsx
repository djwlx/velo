import type { ManagedFile } from '@velo/shared';
import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'wouter';
import { Card, Table } from '@douyinfe/semi-ui';
import type { ColumnProps } from '@douyinfe/semi-ui/lib/es/table';

import { FileName } from '@/apps/files/components/file-name';
import { FileBreadcrumb } from '@/apps/files/components/file-breadcrumb';
import { LoadMore } from '@/apps/files/components/load-more';
import { useFileList } from '@/apps/files/useFileList';
import { withAuth } from '@/components/permission';
import {
  downloadLocalFile,
  getLocalFiles,
  getLocalFileUrl,
} from '@/services/file';
import { formatFileSize } from '@/utils/file';
import { isVideoFileName } from '@/apps/video/utils';
import { getLocalDirectoryLocation } from './utils';

function FileListLocal() {
  const [searchParams] = useSearchParams();
  const [, setLocation] = useLocation();
  const directory = searchParams.get('path') ?? '';

  const loadPage = useCallback(
    async ({ cid, page, pageSize }: { cid: string; page: number; pageSize: number }) => {
      const response = await getLocalFiles(cid, page, pageSize);
      return {
        ...response.data,
        path: response.data.path.map((entry) => ({
          cid: entry.path,
          name: entry.name,
        })),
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
    refresh,
    loadMore,
  } = useFileList({ cid: directory, loadPage });

  const openEntry = (item: ManagedFile) => {
    if (item.isDirectory) {
      setLocation(getLocalDirectoryLocation(item.path));
    } else if (isVideoFileName(item.name)) {
      const videoPath = `/video?${new URLSearchParams({ type: 'local', path: item.path }).toString()}`;
      setLocation(videoPath);
    } else if (
      /^(?:image\/|audio\/|application\/pdf$)/.test(item.contentType ?? '')
    ) {
      window.open(getLocalFileUrl(item.path), '_blank', 'noopener');
    } else {
      downloadLocalFile(item.path, item.name);
    }
  };

  const columns: ColumnProps<ManagedFile>[] = [
    {
      key: 'name',
      dataIndex: 'name',
      title: '名称',
      render: (_value, item) => (
        <FileName
          name={item.name}
          isDirectory={item.isDirectory}
          onActivate={() => openEntry(item)}
        />
      ),
    },
    {
      key: 'size',
      dataIndex: 'size',
      title: '大小',
      render: (_value, item) =>
        item.isDirectory ? '—' : formatFileSize(item.size),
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
            setLocation(
              entry.cid === '/'
                ? '/files'
                : getLocalDirectoryLocation(entry.cid)
            )
          }
        />
        <Table<ManagedFile>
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
              openEntry(item);
            },
          })}
        />
      </Card>
    </main>
  );
}

export default withAuth(FileListLocal, { permission: 'file:read' });
