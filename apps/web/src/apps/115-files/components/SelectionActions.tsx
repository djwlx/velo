import { cacheVideos } from '@/services/pan115';

import type { ItemsType } from '../types';
import { CacheButton } from './CacheButton';
import { DeleteButton } from './DeleteButton';

export function SelectionActions({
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
