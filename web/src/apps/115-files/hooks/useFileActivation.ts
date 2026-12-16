import { useCallback } from 'react';
import { useLocation } from 'wouter';

import { isPreviewableFileName } from '../components/file-name';
import type { ItemsType } from '../types';
import {
  ROOT_ENTRY,
  downloadFile,
  getFileDirectoryLocation,
  previewFile,
} from '../utils';

/** 115 文件的打开/预览/下载行为。 */
export function useFileActivation() {
  const [, setLocation] = useLocation();

  const navigate = useCallback(
    (nextCid: string) => {
      setLocation(getFileDirectoryLocation(nextCid));
    },
    [setLocation]
  );

  const activate = useCallback(
    (item: ItemsType) => {
      if (item.isDir) {
        navigate(item.cid ?? ROOT_ENTRY.cid);
        return;
      }
      if (!item.pickCode) return;
      if (isPreviewableFileName(item.name)) previewFile(item.pickCode);
      else downloadFile(item.pickCode, item.name);
    },
    [navigate]
  );

  return { navigate, activate };
}
