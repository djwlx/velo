import { useState } from 'react';
import { IconBook, IconLoading, IconSearch } from '@douyinfe/semi-icons';
import { Button, Input, Tag } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';

import { MangaCard } from './components/manga-card';
import { useMangaSearch } from './hooks/useMangaSearch';
import type { MangaProviderSearchStatus } from './hooks/useMangaSearch';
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

function MangaSearchPage() {
  const [keyword, setKeyword] = useState('');
  const { items, statuses, hasSearched, isSearching, search } =
    useMangaSearch();

  const handleSearch = () => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      toast.add({ type: 'warning', title: '请输入搜索关键词' });
      return;
    }
    search(trimmed);
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1>漫画搜索</h1>
          <p>同时搜索三个提供商，结果按返回顺序追加</p>
        </div>
        <div className={styles.searchBar}>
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
          {statuses.map((status) => (
            <Tag key={status.key} size="small" color={statusColor(status)}>
              {statusLabel(status)}
            </Tag>
          ))}
        </div>
      </header>

      {!hasSearched ? (
        <div className={styles.emptyState}>
          <IconBook className={styles.emptyIcon} aria-hidden="true" />
          <p>输入关键词开始搜索</p>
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
            <MangaCard key={`${item.provider}-${item.id}`} item={item} />
          ))}
        </div>
      ) : null}

      {hasSearched && !isSearching && items.length === 0 ? (
        <div className={styles.emptyState}>
          <p>没有找到相关漫画</p>
        </div>
      ) : null}
    </main>
  );
}

export default withAuth(MangaSearchPage, { permission: 'admin' });
