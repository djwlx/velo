import { useEffect, useState } from 'react';
import {
  IconBook,
  IconDownload,
  IconLoading,
  IconRefresh,
  IconSearch,
  IconSync,
} from '@douyinfe/semi-icons';
import { Button, Input, Tag, Typography } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { toast } from '@/lib/toast';
import {
  checkMangaLibraryUpdates,
  startMangaLibraryUpdates,
} from '@/services/manga';
import type { MangaLibraryUpdateCheckResult } from '@/services/manga';
import { MANGA_LIBRARY_CHANGED_EVENT } from '../../events';
import { useMangaLibrary } from '../../hooks/useMangaLibrary';
import { LocalSeriesCard } from '../local-series-card';
import styles from './index.module.scss';

export function LocalPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [, navigate] = useLocation();
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [localVersion, setLocalVersion] = useState(0);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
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
          title: `检查完成，${result.skipped} 部本地导入漫画跳过在线检查`,
        });
      } else {
        toast.add({ type: 'success', title: '所有本地漫画都是最新的' });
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
            icon={<IconSync />}
            loading={checking}
            disabled={updating}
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
          <p>还没有本地漫画，去搜索页下载一部吧</p>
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
    </section>
  );
}
