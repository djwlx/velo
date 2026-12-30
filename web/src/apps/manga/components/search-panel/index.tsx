import { useState } from 'react';
import { IconBook, IconLoading, IconSearch } from '@douyinfe/semi-icons';
import { Button, Input, Select, Tag } from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import type { MangaProviderKey } from '@/services/manga';

import {
  MANGA_SEARCH_PROVIDERS,
  useMangaSearch,
} from '../../hooks/useMangaSearch';
import type {
  MangaProviderSearchStatus,
  MangaSearchItem,
} from '../../hooks/useMangaSearch';
import { DownloadModal } from '../download-modal';
import { SearchCard } from '../search-card';
import { SeriesBooksModal } from '../series-books-modal';
import styles from './index.module.scss';

function statusColor(status: MangaProviderSearchStatus) {
  if (status.state === 'searching') return 'blue';
  if (status.state === 'done') return 'green';
  if (status.state === 'error') return 'red';
  return 'grey';
}

function statusLabel(status: MangaProviderSearchStatus) {
  if (status.state === 'searching') return `${status.name} 搜索中`;
  if (status.state === 'done') return `${status.name} ${status.count} 条`;
  if (status.state === 'error') return `${status.name} 失败`;
  return status.name;
}

const PROVIDER_OPTIONS = [
  { label: '全部提供商', value: '' },
  ...MANGA_SEARCH_PROVIDERS.map((provider) => ({
    label: provider.name,
    value: provider.key,
  })),
];

export function SearchPanel({
  onDownloadStarted,
}: {
  onDownloadStarted?: () => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [providerFilter, setProviderFilter] = useState<MangaProviderKey | ''>(
    ''
  );
  const [downloadItem, setDownloadItem] = useState<MangaSearchItem | null>(
    null
  );
  const [viewAllState, setViewAllState] = useState<{
    item: MangaSearchItem;
    autoPreviewFirst: boolean;
  } | null>(null);
  const { items, statuses, hasSearched, isSearching, search } =
    useMangaSearch();
  const visibleStatuses = providerFilter
    ? statuses.filter((status) => status.key === providerFilter)
    : statuses;
  const handleSearch = () => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      toast.add({ type: 'warning', title: '请输入搜索关键词' });
      return;
    }
    search(trimmed, providerFilter || undefined);
  };

  return (
    <section className={styles.panel}>
      <div className={styles.searchBar}>
        <Select
          className={styles.providerSelect}
          size="large"
          value={providerFilter}
          optionList={PROVIDER_OPTIONS}
          insetLabel="提供商"
          aria-label="搜索提供商"
          onChange={(value) =>
            setProviderFilter(
              typeof value === 'string' && value
                ? (value as MangaProviderKey)
                : ''
            )
          }
        />
        <Input
          value={keyword}
          size="large"
          showClear
          prefix={<IconSearch />}
          placeholder="输入漫画名称或关键词"
          aria-label="漫画搜索关键词"
          onChange={setKeyword}
          onEnterPress={handleSearch}
        />
        <Button
          theme="solid"
          type="primary"
          size="large"
          icon={<IconSearch />}
          loading={isSearching}
          onClick={handleSearch}
        >
          搜索
        </Button>
      </div>
      <div className={styles.statuses}>
        {visibleStatuses.map((status) => (
          <Tag key={status.key} size="small" color={statusColor(status)}>
            {statusLabel(status)}
          </Tag>
        ))}
      </div>

      {!hasSearched ? (
        <div className={styles.emptyState}>
          <IconBook className={styles.emptyIcon} aria-hidden="true" />
          <p>输入关键词开始搜索，悬停封面可下载到本地</p>
        </div>
      ) : null}

      {hasSearched && isSearching && items.length === 0 ? (
        <div className={styles.loadingState}>
          <IconLoading spin />
          <span>正在并行搜索…</span>
        </div>
      ) : null}

      {hasSearched && items.length > 0 ? (
        <div className={styles.grid}>
          {items.map((item) => (
            <SearchCard
              key={`${item.provider}-${item.id}`}
              item={item}
              onDownload={setDownloadItem}
              onViewAll={(selected) =>
                setViewAllState({ item: selected, autoPreviewFirst: false })
              }
              onPreview={(selected) =>
                setViewAllState({ item: selected, autoPreviewFirst: true })
              }
            />
          ))}
        </div>
      ) : null}

      {hasSearched && !isSearching && items.length === 0 ? (
        <div className={styles.emptyState}>
          <p>没有找到相关漫画</p>
        </div>
      ) : null}

      {viewAllState ? (
        <SeriesBooksModal
          item={viewAllState.item}
          autoPreviewFirst={viewAllState.autoPreviewFirst}
          onClose={() => setViewAllState(null)}
          onDownload={(item) => {
            setViewAllState(null);
            setDownloadItem(item);
          }}
        />
      ) : null}

      {downloadItem ? (
        <DownloadModal
          provider={downloadItem.provider}
          providerName={downloadItem.providerName}
          seriesId={downloadItem.id}
          title={downloadItem.title}
          onCancel={() => setDownloadItem(null)}
          onStarted={onDownloadStarted}
        />
      ) : null}
    </section>
  );
}
