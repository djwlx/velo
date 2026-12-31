import { IconDownload, IconRefresh } from '@douyinfe/semi-icons';
import { Button, Space } from '@douyinfe/semi-ui';

import { ProviderFilter } from '../../../components/provider-filter';

export function FolderActions({
  providerFilter,
  onProviderChange,
  hasFolders,
  allSelected,
  onToggleSelectAll,
  selectedCount,
  startingDownload,
  onDownloadSelected,
  startingTag,
  onTagSelected,
  trashing,
  onTrashSelected,
  loading,
  loadingMore,
  onRefresh,
}: {
  providerFilter?: string;
  onProviderChange: (value?: string) => void;
  hasFolders: boolean;
  allSelected: boolean;
  onToggleSelectAll: () => void;
  selectedCount: number;
  startingDownload: boolean;
  onDownloadSelected: () => void;
  startingTag: boolean;
  onTagSelected: () => void;
  trashing: boolean;
  onTrashSelected: () => void;
  loading: boolean;
  loadingMore: boolean;
  onRefresh: () => void;
}) {
  return (
    <Space wrap>
      <ProviderFilter value={providerFilter} onChange={onProviderChange} />
      <Button disabled={!hasFolders} onClick={onToggleSelectAll}>
        {allSelected ? '取消全选' : '全选'}
      </Button>
      <Button
        type="primary"
        icon={<IconDownload />}
        loading={startingDownload}
        disabled={selectedCount === 0}
        onClick={onDownloadSelected}
      >
        缓存到本地{selectedCount ? ` (${selectedCount})` : ''}
      </Button>
      <Button
        theme="outline"
        type="primary"
        loading={startingTag}
        disabled={selectedCount === 0}
        onClick={onTagSelected}
      >
        打标签{selectedCount ? ` (${selectedCount})` : ''}
      </Button>
      <Button
        type="danger"
        loading={trashing}
        disabled={selectedCount === 0}
        onClick={onTrashSelected}
      >
        放入废纸篓{selectedCount ? ` (${selectedCount})` : ''}
      </Button>
      <Button
        icon={<IconRefresh spin={loading} />}
        disabled={loading || loadingMore}
        onClick={onRefresh}
      >
        刷新
      </Button>
    </Space>
  );
}
