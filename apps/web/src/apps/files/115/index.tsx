import {
  FileName,
  isPreviewableFileName,
} from '@/apps/files/components/file-name';
import { CacheButton } from './components/CacheButton';
import { DeleteButton } from './components/DeleteButton';
import {
  FileListTable,
  type FileListTableColumn,
  type FileListTableLoadParams,
} from '@/components/file-list-table';
import { Card } from '@/components/ui/card';
import { withAuth } from '@/components/permission';
import { cacheVideos, getFileList } from '@/services/pan115';
import { formatFileSize } from '@/utils/file';
import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'wouter';
import { getFileDirectoryLocation } from '../utils';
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
      if (currentCid && /^\d+$/.test(currentCid)) {
        query.set('path', currentCid);
      }

      const videoPath = `/video?${query.toString()}`;

      setLocation(videoPath);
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

      if (isVideoFileName(item.name)) {
        openVideo(item);
      } else if (isPreviewableFileName(item.name)) {
        previewFile(item.pickCode);
      } else {
        downloadFile(item.pickCode, item.name);
      }
    },
    [navigate, openVideo]
  );

  const loadPage = useCallback(
    async ({ cid, page, pageSize }: FileListTableLoadParams) => {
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

  const columns: FileListTableColumn<ItemsType>[] = [
    {
      key: 'name',
      title: '名称',
      className: 'w-full',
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
      title: '大小',
      render: (_value, item) => {
        if (!_value) {
          return '-';
        }

        return formatFileSize(item.size);
      },
    },
  ];

  return (
    <main className="px-4 py-6">
      <Card className="gap-0">
        <FileListTable
          cid={cid}
          columns={columns}
          loadPage={loadPage}
          pageSize={PAGE_SIZE}
          onRowClick={activate}
          selection={{
            getKey: (item) => item.id,
            renderActions: (selectedItems, { refresh }) => {
              const allFolders = selectedItems.every(
                (item) => item.isDir && item.cid && /^\d+$/.test(item.cid)
              );

              const cids = allFolders
                ? selectedItems.map((item) => item.cid ?? '')
                : [];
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
                  <DeleteButton
                    items={selectedItems}
                    onDeleted={refresh}
                  />
                </>
              );
            },
          }}
          onNavigate={(entry) =>
            entry.cid === '/' ? setLocation('/files') : navigate(entry.cid)
          }
        />
      </Card>
    </main>
  );
}

export default withAuth(FileList115, { permission: 'file:read' });
