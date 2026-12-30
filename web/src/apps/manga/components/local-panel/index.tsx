import { useState } from 'react';
import {
  IconBook,
  IconLoading,
  IconRefresh,
  IconSearch,
} from '@douyinfe/semi-icons';
import { Button, Input } from '@douyinfe/semi-ui';

import { useMangaLibrary } from '../../hooks/useMangaLibrary';
import { LocalSeriesCard } from '../local-series-card';
import { LocalSeriesModal } from '../local-series-modal';
import type { MangaLibrarySeries } from '@/services/manga';
import styles from './index.module.scss';

export function LocalPanel({
  refreshKey = 0,
}: {
  refreshKey?: number;
}) {
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<MangaLibrarySeries | null>(null);
  const { items, total, loading, loadingMore, error, hasMore, loadMore } =
    useMangaLibrary({ keyword, refreshKey });

  const handleSearch = () => {
    setKeyword(keywordInput.trim());
  };

  return (
    <section className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.searchBar}>
          <Input
            value={keywordInput}
            showClear
            prefix={<IconSearch />}
            placeholder="筛选本地漫画标题、标签或描述"
            aria-label="筛选本地漫画"
            onChange={setKeywordInput}
            onEnterPress={handleSearch}
          />
          <Button icon={<IconSearch />} onClick={handleSearch}>
            筛选
          </Button>
        </div>
        <span className={styles.total}>共 {total} 部本地漫画</span>
      </div>

      {loading && items.length === 0 ? (
        <div className={styles.loadingState}>
          <IconLoading spin />
          <span>正在加载本地漫画…</span>
        </div>
      ) : null}

      {error && items.length === 0 ? (
        <div className={styles.errorState} role="alert">
          <p>{error}</p>
        </div>
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <div className={styles.emptyState}>
          <IconBook className={styles.emptyIcon} aria-hidden="true" />
          <p>还没有本地漫画，去搜索页下载一部吧</p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className={styles.grid}>
          {items.map((series) => (
            <LocalSeriesCard
              key={`${series.provider}:${series.seriesId}`}
              series={series}
              onOpen={setSelected}
            />
          ))}
        </div>
      ) : null}

      {error && items.length > 0 ? (
        <div className={styles.errorBanner} role="alert">
          {error}
        </div>
      ) : null}

      {hasMore ? (
        <div className={styles.loadMoreRow}>
          <Button
            icon={loadingMore ? <IconRefresh spin /> : undefined}
            loading={loadingMore}
            onClick={() => void loadMore()}
          >
            加载更多
          </Button>
        </div>
      ) : null}

      {selected ? (
        <LocalSeriesModal
          provider={selected.provider}
          seriesId={selected.seriesId}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </section>
  );
}
