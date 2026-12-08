import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'wouter';

import { isPreviewableFileName } from '../components/file-name';
import type { ItemsType } from '../types';
import {
  ROOT_ENTRY,
  downloadFile,
  getFileDirectoryLocation,
  isVideoFileName,
  previewFile,
} from '../utils';

/** 115 文件的打开/预览/下载行为。 */
export function useFileActivation() {
  const [searchParams] = useSearchParams();
  const [, setLocation] = useLocation();

  const navigate = useCallback(
    (nextCid: string) => {
      setLocation(getFileDirectoryLocation(nextCid));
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

  return { navigate, activate };
}
