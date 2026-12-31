import { useEffect, useState } from 'react';
import {
  IconBook,
  IconFolderOpen,
  IconLoading,
  IconRefresh,
  IconScan,
  IconSearch,
} from '@douyinfe/semi-icons';
import { Button, Input, Select } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { toast } from '@/lib/toast';
import { getMangaLibraryRoots, scanMangaLibrary } from '@/services/manga';
import type { MangaLibraryFilter } from '@/services/manga';

import {
  MANGA_LIBRARY_CHANGED_EVENT,
  notifyMangaLibraryChanged,
} from '../../events';
import { useMangaLibrary } from '../../hooks/useMangaLibrary';
import { LibraryRootsModal } from '../library-roots-modal';
import { LocalSeriesCard } from '../local-series-card';
import styles from './index.module.scss';

const FILTER_OPTIONS: Array<{ label: string; value: '' | MangaLibraryFilter }> =
  [
    { label: '全部', value: '' },
    { label: '已整理', value: 'organized' },
    { label: '未整理', value: 'unorganized' },
  ];

export function LocalPanel() {
  const [, navigate] = useLocation();
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState<'' | MangaLibraryFilter>('');
  const [localVersion, setLocalVersion] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [roots, setRoots] = useState<string[]>([]);
  const [rootsModalOpen, setRootsModalOpen] = useState(false);
  const { items, total, loading, loadingMore, error, hasMore, loadMore } =
    useMangaLibrary({
      keyword,
      ...(filter ? { filter } : {}),
      refreshKey: localVersion,
    });

  useEffect(() => {
    const handleChanged = () => {
      setLocalVersion((value) => value + 1);
    };
    window.addEventListener(MANGA_LIBRARY_CHANGED_EVENT, handleChanged);
    return () =>
      window.removeEventListener(MANGA_LIBRARY_CHANGED_EVENT, handleChanged);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getMangaLibraryRoots()
      .then((response) => {
        if (!cancelled) setRoots(response.data.roots);
      })
      .catch(() => {
        if (!cancelled) setRoots([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runScan = async () => {
    setScanning(true);
    try {
      const response = await scanMangaLibrary();
      const result = response.data;
      const summary = `${result.seriesCount} 部漫画 · ${result.chapterCount} 话`;
      if (result.errors.length > 0) {
        toast.add({
          type: 'warning',
          title: `读取完成，但有 ${result.errors.length} 个目录处理失败：${summary}`,
        });
      } else {
        toast.add({
          type: 'success',
          title: `本地漫画已刷新：${summary}`,
        });
      }
      setLocalVersion((value) => value + 1);
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setScanning(false);
    }
  };

  const handleScan = async () => {
    if (scanning) return;
    if (!roots.length) {
      setRootsModalOpen(true);
      return;
    }
    await runScan();
  };

  const handleRootsSaved = (nextRoots: string[]) => {
    setRoots(nextRoots);
    setRootsModalOpen(false);
    if (nextRoots.length > 0) {
      void runScan();
    }
  };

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
            placeholder="筛选本地漫画标题、标签或作者"
            aria-label="筛选本地漫画"
            onChange={setKeywordInput}
            onEnterPress={handleSearch}
          />
          <Button icon={<IconSearch />} onClick={handleSearch}>
            筛选
          </Button>
        </div>
        <div className={styles.toolbarActions}>
          <Select
            className={styles.filterSelect}
            value={filter}
            optionList={FILTER_OPTIONS}
            aria-label="筛选本地漫画状态"
            onChange={(value) =>
              setFilter(
                typeof value === 'string' && value
                  ? (value as MangaLibraryFilter)
                  : ''
              )
            }
          />
          <span className={styles.total}>共 {total} 部本地漫画</span>
          <Button
            icon={<IconFolderOpen />}
            disabled={scanning}
            onClick={() => setRootsModalOpen(true)}
          >
            本地目录
          </Button>
          <Button
            icon={<IconScan />}
            loading={scanning}
            onClick={() => void handleScan()}
          >
            刷新目录
          </Button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className={styles.loadingState}>
          <IconLoading spin />
          <span>正在读取本地漫画…</span>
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
          <p>
            {filter
              ? '当前筛选条件下没有本地漫画'
              : roots.length
                ? '本地目录中还没有发现漫画，请检查目录结构后重新刷新'
                : '还没有本地漫画，先配置本地漫画目录并刷新'}
          </p>
          <Button
            icon={<IconFolderOpen />}
            disabled={scanning}
            onClick={() => setRootsModalOpen(true)}
          >
            {roots.length ? '查看本地目录' : '配置本地目录'}
          </Button>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className={styles.grid}>
          {items.map((series) => (
            <LocalSeriesCard
              key={series.localSeriesId}
              series={series}
              onOpen={(selected) =>
                navigate(
                  `/manga/series?localSeriesId=${encodeURIComponent(selected.localSeriesId)}`
                )
              }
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

      <LibraryRootsModal
        visible={rootsModalOpen}
        onClose={() => setRootsModalOpen(false)}
        onSaved={handleRootsSaved}
      />
    </section>
  );
}
