import { useState } from 'react';
import { IconBook, IconLoading, IconSearch } from '@douyinfe/semi-icons';
import { Button, Input, Select, Tag } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { toast } from '@/lib/toast';
import { addMangaFollow } from '@/services/manga';
import type { MangaProviderKey } from '@/services/manga';

import {
  MANGA_SEARCH_PROVIDERS,
  useMangaSearch,
} from '../../hooks/useMangaSearch';
import type {
  MangaProviderSearchStatus,
  MangaSearchItem,
} from '../../hooks/useMangaSearch';
import { SearchCard } from '../search-card';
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

function downloadPagePath(item: MangaSearchItem): string {
  const params = new URLSearchParams({
    provider: item.provider,
    providerName: item.providerName,
    seriesId: item.id,
    title: item.title,
  });
  return `/manga/download?${params.toString()}`;
}

function onlineSeriesPagePath(
  item: MangaSearchItem,
  autoPreview = false
): string {
  const params = new URLSearchParams({
    provider: item.provider,
    providerName: item.providerName,
    id: item.id,
    title: item.title,
  });
  if (autoPreview) params.set('autoPreview', '1');
  return `/manga/online-series?${params.toString()}`;
}

export function SearchPanel() {
  const [, navigate] = useLocation();
  const [keyword, setKeyword] = useState('');
  const [providerFilter, setProviderFilter] = useState<MangaProviderKey | ''>(
    ''
  );
  const [followingKey, setFollowingKey] = useState<string | null>(null);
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

  const handleFollow = async (item: MangaSearchItem) => {
    const key = `${item.provider}:${item.id}`;
    if (followingKey) return;
    setFollowingKey(key);
    try {
      await addMangaFollow({ provider: item.provider, seriesId: item.id });
      toast.add({ type: 'success', title: `已加入追更：${item.title}` });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setFollowingKey(null);
    }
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
          <p>输入关键词开始搜索，可预览、追更或下载到本地</p>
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
              following={followingKey === `${item.provider}:${item.id}`}
              onDownload={(selected) => navigate(downloadPagePath(selected))}
              onFollow={(selected) => void handleFollow(selected)}
              onViewAll={(selected) => navigate(onlineSeriesPagePath(selected))}
              onPreview={(selected) =>
                navigate(onlineSeriesPagePath(selected, true))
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
    </section>
  );
}
