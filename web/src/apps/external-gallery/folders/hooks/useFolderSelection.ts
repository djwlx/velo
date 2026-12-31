import { useCallback, useState } from 'react';

import type { ExternalGalleryFolder } from '@/services/integration';

import { folderKey } from '../../utils';

export function useFolderSelection(folders: ExternalGalleryFolder[]) {
  const [selectedFolders, setSelectedFolders] = useState<
    Record<string, ExternalGalleryFolder>
  >({});

  const hasFolders = folders.length > 0;
  const allSelected =
    hasFolders &&
    folders.every((folder) => Boolean(selectedFolders[folderKey(folder)]));
  const selectedCount = Object.keys(selectedFolders).length;

  const toggleFolder = useCallback((folder: ExternalGalleryFolder) => {
    const key = folderKey(folder);
    setSelectedFolders((previous) => {
      if (previous[key]) {
        const next = { ...previous };
        delete next[key];
        return next;
      }
      return { ...previous, [key]: folder };
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedFolders(
      allSelected
        ? {}
        : Object.fromEntries(
            folders.map((folder) => [folderKey(folder), folder])
          )
    );
  }, [allSelected, folders]);

  const toggleFolders = useCallback(
    (targetFolders: ExternalGalleryFolder[]) => {
      setSelectedFolders((previous) => {
        const allGroupSelected =
          targetFolders.length > 0 &&
          targetFolders.every((folder) => Boolean(previous[folderKey(folder)]));
        const next = { ...previous };
        if (allGroupSelected) {
          for (const folder of targetFolders) delete next[folderKey(folder)];
        } else {
          for (const folder of targetFolders) next[folderKey(folder)] = folder;
        }
        return next;
      });
    },
    []
  );

  const clearSelection = useCallback(() => setSelectedFolders({}), []);

  return {
    selectedFolders,
    selectedCount,
    allSelected,
    hasFolders,
    toggleFolder,
    toggleSelectAll,
    toggleFolders,
    clearSelection,
  };
}
