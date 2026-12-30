import { useEffect, useState } from 'react';
import {
  IconBook,
  IconDownload,
  IconFolderOpen,
  IconLoading,
  IconRefresh,
  IconScan,
  IconSearch,
  IconSync,
} from '@douyinfe/semi-icons';
import { Button, Input, Tag, Typography } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { toast } from '@/lib/toast';
import {
  checkMangaLibraryUpdates,
  getMangaLibraryRoots,
  scanMangaLibrary,
  startMangaLibraryUpdates,
} from '@/services/manga';
import type { MangaLibraryUpdateCheckResult } from '@/services/manga';
import {
  MANGA_LIBRARY_CHANGED_EVENT,
  notifyMangaLibraryChanged,
} from '../../events';
import { useMangaLibrary } from '../../hooks/useMangaLibrary';
import { LibraryRootsModal } from '../library-roots-modal';
import { LocalSeriesCard } from '../local-series-card';
import styles from './index.module.scss';

export function LocalPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [, navigate] = useLocation();
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [localVersion, setLocalVersion] = useState(0);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [roots, setRoots] = useState<string[]>([]);
  const [rootsModalOpen, setRootsModalOpen] = useState(false);
  const [updateCheck, setUpdateCheck] =
    useState<MangaLibraryUpdateCheckResult | null>(null);
  const { items, total, loading, loadingMore, error, hasMore, loadMore } =
    useMangaLibrary({ keyword, refreshKey: refreshKey + localVersion });

  useEffect(() => {
    const handleChanged = () => {
      setLocalVersion((value) => value + 1);
      setUpdateCheck(null);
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

  const handleScan = async () => {
    if (scanning) return;
    if (!roots.length) {
      setRootsModalOpen(true);
      return;
    }
    setScanning(true);
    try {
      const response = await scanMangaLibrary();
      const result = response.data;
      const parts = [
        `${result.seriesCount} 部漫画`,
        `${result.chapterCount} 话`,
        `新增 ${result.addedChapters}`,
        `移除 ${result.removedChapters}`,
      ];
      if (result.errors.length > 0) {
        toast.add({
          type: 'warning',
          title: `扫描完成，但有 ${result.errors.length} 个目录处理失败：${parts.join(' · ')}`,
        });
      } else {
        toast.add({
          type: 'success',
          title: `扫描完成：${parts.join(' · ')}`,
        });
      }
      setLocalVersion((value) => value + 1);
      setUpdateCheck(null);
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setScanning(false);
    }
  };

  const handleRootsSaved = (nextRoots: string[]) => {
    setRoots(nextRoots);
    setRootsModalOpen(false);
    if (nextRoots.length > 0) {
      // 保存目录后直接触发一次扫描。
      void (async () => {
        setScanning(true);
        try {
          const response = await scanMangaLibrary();
          const result = response.data;
          toast.add({
            type: result.errors.length > 0 ? 'warning' : 'success',
            title: `扫描完成：${result.seriesCount} 部漫画 · ${result.chapterCount} 话 · 新增 ${result.addedChapters} · 移除 ${result.removedChapters}`,
          });
          setLocalVersion((value) => value + 1);
          setUpdateCheck(null);
          notifyMangaLibraryChanged();
        } catch {
          // 请求层已经提示错误。
        } finally {
          setScanning(false);
        }
      })();
    }
  };

  const handleSearch = () => {
    setKeyword(keywordInput.trim());
  };

  const handleCheckUpdates = async () => {
    if (checking || updating) return;
    setChecking(true);
    try {
      const response = await checkMangaLibraryUpdates();
      const result = response.data;
      setUpdateCheck(result);
      if (result.updates.length > 0) {
        toast.add({
          type: 'success',
          title: `检测到 ${result.updates.length} 部漫画有更新`,
        });
      } else if (result.failures.length > 0) {
        toast.add({
          type: 'warning',
          title: `检查完成，但有 ${result.failures.length} 部漫画检查失败`,
        });
      } else if (result.skipped > 0) {
        toast.add({
          type: 'success',
          title: `检查完成，${result.skipped} 部未关联来源的漫画已跳过`,
        });
      } else {
        toast.add({ type: 'success', title: '未发现可更新的已关联漫画' });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setChecking(false);
    }
  };

  const handleUpdateAll = async () => {
    if (updating || checking || !updateCheck?.updates.length) return;
    setUpdating(true);
    try {
      const response = await startMangaLibraryUpdates(
        updateCheck.updates.map((item) => ({
          localSeriesId: item.localSeriesId,
        }))
      );
      const { started, failed } = response.data;
      if (failed.length > 0) {
        toast.add({
          type: 'warning',
          title: `${failed.length} 部漫画启动更新失败${
            failed[0] ? `：${failed[0].message}` : ''
          }`,
        });
      }
      if (started.length > 0) {
        toast.add({
          type: 'success',
          title: `已为 ${started.length} 部漫画创建更新任务`,
        });
        setLocalVersion((value) => value + 1);
      }
      const failedKeys = new Set(failed.map((item) => item.localSeriesId));
      setUpdateCheck((current) =>
        current
          ? {
              ...current,
              updates: current.updates.filter((item) =>
                failedKeys.has(item.localSeriesId)
              ),
            }
          : current
      );
    } catch {
      // 请求层已经提示错误。
    } finally {
      setUpdating(false);
    }
  };

  const closeUpdateCheck = () => {
    if (!updating) setUpdateCheck(null);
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
        <div className={styles.toolbarActions}>
          <span className={styles.total}>共 {total} 部本地漫画</span>
          <Button
            icon={<IconFolderOpen />}
            disabled={updating || scanning}
            onClick={() => setRootsModalOpen(true)}
          >
            本地目录
          </Button>
          <Button
            icon={<IconScan />}
            loading={scanning}
            disabled={updating}
            onClick={() => void handleScan()}
          >
            扫描本地库
          </Button>
          <Button
            icon={<IconSync />}
            loading={checking}
            disabled={updating || scanning}
            onClick={() => void handleCheckUpdates()}
          >
            检测更新
          </Button>
        </div>
      </div>

      {updateCheck &&
      (updateCheck.updates.length > 0 || updateCheck.failures.length > 0) ? (
        <div className={styles.updatePanel}>
          <div className={styles.updateHeader}>
            <div className={styles.updateTitle}>
              <Typography.Text strong>
                {updateCheck.updates.length > 0
                  ? `发现 ${updateCheck.updates.length} 部漫画有最新集数`
                  : '没有发现可更新的漫画'}
              </Typography.Text>
              {updateCheck.failures.length > 0 ? (
                <Typography.Text type="warning" size="small">
                  {updateCheck.failures.length} 部检查失败
                </Typography.Text>
              ) : null}
            </div>
            <div className={styles.updateActions}>
              {updateCheck.updates.length > 0 ? (
                <Button
                  theme="solid"
                  type="primary"
                  icon={<IconDownload />}
                  loading={updating}
                  onClick={() => void handleUpdateAll()}
                >
                  一键更新
                </Button>
              ) : null}
              <Button disabled={updating} onClick={closeUpdateCheck}>
                关闭
              </Button>
            </div>
          </div>
          {updateCheck.updates.length > 0 ? (
            <div className={styles.updateList}>
              {updateCheck.updates.map((item) => (
                <div key={item.localSeriesId} className={styles.updateItem}>
                  <Typography.Text
                    ellipsis={{ showTooltip: true }}
                    className={styles.updateItemTitle}
                  >
                    {item.title}
                  </Typography.Text>
                  <div className={styles.updateItemTags}>
                    {item.sources.map((source) => (
                      <Tag
                        key={`${source.provider}:${source.seriesId}`}
                        size="small"
                        color="blue"
                      >
                        {source.providerName} +{source.newChapterCount}
                      </Tag>
                    ))}
                    <Tag size="small" color="green">
                      新增 {item.newChapterCount} 话
                    </Tag>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {updateCheck.failures.length > 0 ? (
            <div className={styles.updateFailures}>
              {updateCheck.failures.slice(0, 5).map((item) => (
                <Typography.Text
                  key={`${item.provider}:${item.seriesId}`}
                  type="danger"
                  size="small"
                  ellipsis={{ showTooltip: true }}
                >
                  {item.title}：{item.message}
                </Typography.Text>
              ))}
              {updateCheck.failures.length > 5 ? (
                <Typography.Text type="tertiary" size="small">
                  还有 {updateCheck.failures.length - 5} 部检查失败
                </Typography.Text>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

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
          <p>
            {roots.length
              ? '本地目录中还没有扫描到漫画，请检查目录结构后重新扫描'
              : '还没有本地漫画，先配置本地漫画目录并扫描'}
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
