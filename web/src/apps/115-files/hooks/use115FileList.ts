import { useCallback } from 'react';

import { useFileList } from './useFileList';
import { getFileList } from '@/services/pan115';

import type { ItemsType } from '../types';
import { PAGE_SIZE, toBreadcrumbs } from '../utils';

/** 115 文件列表的数据加载，隔离接口字段和通用分页逻辑。 */
export function use115FileList(cid: string) {
  const loadPage = useCallback(
    async ({
      cid,
      page,
      pageSize,
    }: {
      cid: string;
      page: number;
      pageSize: number;
    }) => {
      const res = await getFileList({ cid, page, pageSize });
      return {
        items: res.data.items.map<ItemsType>((item) => ({
          id: item.id,
          name: item.name,
          isDir: item.isDirectory,
          cid: item.cid,
          size: item.size,
          pickCode: item.pickCode,
          previewable: item.previewable,
        })),
        page: res.data.page,
        total: res.data.total,
        path: toBreadcrumbs(res.data.path),
      };
    },
    []
  );

  return useFileList({ cid, loadPage, pageSize: PAGE_SIZE });
}
