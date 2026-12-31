import { useState } from 'react';
import {
  IconBook,
  IconDelete,
  IconDownload,
  IconEyeOpened,
  IconImage,
  IconLoading,
  IconRefresh,
  IconSearch,
  IconSync,
  IconTick,
} from '@douyinfe/semi-icons';
import {
  Badge,
  Button,
  Input,
  Select,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { toast } from '@/lib/toast';
import {
  checkMangaFollowUpdates,
  deleteMangaFollow,
  downloadMangaFollow,
  setMangaFollowChapters,
  startMangaFollowUpdates,
} from '@/services/manga';
import type {
  MangaFollowSeries,
  MangaFollowUpdateCheckResult,
} from '@/services/manga';

import { ChapterSelectionModal } from '../chapter-selection-modal';
import { useMangaFollows } from '../../hooks/useMangaFollows';
import styles from './index.module.scss';

function FollowCard({
  item,
  busy,
  onOpenOnline,
  onEditIncluded,
  onDownload,
  onDelete,
}: {
  item: MangaFollowSeries;
  busy: boolean;
  onOpenOnline: (item: MangaFollowSeries) => void;
  onEditIncluded: (item: MangaFollowSeries) => void;
  onDownload: (item: MangaFollowSeries) => void;
  onDelete: (item: MangaFollowSeries) => void;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const hasCover = Boolean(item.coverUrl) && !coverFailed;

  return (
    <article className={styles.card}>
      <Badge
        className={styles.coverBadge}
        count={item.updatePending ? '有更新' : 0}
        type="danger"
        theme="solid"
      >
        <button
          type="button"
          className={styles.cover}
          aria-label={`查看在线漫画 ${item.title}`}
          onClick={() => onOpenOnline(item)}
        >
          {hasCover ? (
            <img
              src={item.coverUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className={styles.coverImage}
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <div className={styles.coverFallback} aria-hidden="true">
              <IconImage />
            </div>
          )}
        </button>
      </Badge>
      <div className={styles.info}>
        <Typography.Text
          strong
          ellipsis={{ rows: 2, showTooltip: true }}
          className={styles.title}
        >
          {item.title}
        </Typography.Text>
        <div className={styles.meta}>
          <Tag size="small" color="blue">
            {item.providerName}
          </Tag>
          <Tag size="small" color="green">
            本地已包含 {item.includedCount} 话
          </Tag>
          {item.updatePending ? (
            <Tag size="small" color="red">
              有更新
            </Tag>
          ) : null}
        </div>
        <div className={styles.actions}>
          <Button
            size="small"
            theme="solid"
            type="primary"
            icon={<IconDownload />}
            disabled={busy}
            onClick={() => onDownload(item)}
          >
            {item.includedCount > 0 ? '下载未包含章节' : '下载章节'}
          </Button>
          <Button
            size="small"
            theme="borderless"
            icon={<IconTick />}
            disabled={busy}
            onClick={() => onEditIncluded(item)}
          >
            标记本地已包含
          </Button>
          <Button
            size="small"
            theme="borderless"
            icon={<IconEyeOpened />}
            disabled={busy}
            onClick={() => onOpenOnline(item)}
          >
            查看在线
          </Button>
          <Button
            size="small"
            theme="borderless"
            type="danger"
            icon={<IconDelete />}
            disabled={busy}
            onClick={() => onDelete(item)}
          >
            删除
          </Button>
        </div>
      </div>
    </article>
  );
}

export function FollowPanel() {
  const [, navigate] = useLocation();
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState<'' | 'pendingUpdate'>('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [updateCheck, setUpdateCheck] =
    useState<MangaFollowUpdateCheckResult | null>(null);
  const [includedTarget, setIncludedTarget] =
    useState<MangaFollowSeries | null>(null);
  const [downloadTarget, setDownloadTarget] =
    useState<MangaFollowSeries | null>(null);
  const { items, total, loading, loadingMore, error, hasMore, loadMore } =
    useMangaFollows({
      keyword,
      ...(filter ? { filter } : {}),
      refreshKey,
    });

  const handleSearch = () => {
    setKeyword(keywordInput.trim());
  };

  const handleCheckUpdates = async () => {
    if (checking || updating) return;
    setChecking(true);
    try {
      const response = await checkMangaFollowUpdates();
      const result = response.data;
      setUpdateCheck(result);
      setRefreshKey((value) => value + 1);
      if (result.updates.length > 0) {
        toast.add({
          type: 'success',
          title: `检测到 ${result.updates.length} 部追更漫画有新章节`,
        });
      } else if (result.failures.length > 0) {
        toast.add({
          type: 'warning',
          title: `检查完成，但有 ${result.failures.length} 部漫画检查失败`,
        });
      } else if (result.skipped > 0) {
        toast.add({
          type: 'success',
          title: `检查完成，${result.skipped} 个来源已跳过`,
        });
      } else {
        toast.add({ type: 'success', title: '所有追更漫画都是最新的' });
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
      const response = await startMangaFollowUpdates(
        updateCheck.updates.map((item) => ({
          followId: item.followId,
          chapterIds: item.newChapters.map((chapter) => chapter.id),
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
          title: `已为 ${started.length} 部漫画创建下载任务`,
        });
        setRefreshKey((value) => value + 1);
      }
      const failedKeys = new Set(failed.map((item) => item.followId));
      setUpdateCheck((current) =>
        current
          ? {
              ...current,
              updates: current.updates.filter((item) =>
                failedKeys.has(item.followId)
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

  const handleDelete = async (item: MangaFollowSeries) => {
    if (pendingIds.has(item.followId)) return;
    setPendingIds((current) => new Set(current).add(item.followId));
    try {
      await deleteMangaFollow(item.followId);
      toast.add({ type: 'success', title: `已取消追更：${item.title}` });
      setUpdateCheck((current) =>
        current
          ? {
              ...current,
              updates: current.updates.filter(
                (update) => update.followId !== item.followId
              ),
            }
          : current
      );
      setRefreshKey((value) => value + 1);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(item.followId);
        return next;
      });
    }
  };

  const openOnline = (item: MangaFollowSeries) => {
    const params = new URLSearchParams({
      provider: item.provider,
      providerName: item.providerName,
      id: item.seriesId,
      title: item.title,
    });
    navigate(`/manga/online-series?${params.toString()}`);
  };

  const handleConfirmIncluded = async (
    followId: string,
    chapterIds: string[]
  ) => {
    const response = await setMangaFollowChapters(followId, chapterIds);
    toast.add({
      type: 'success',
      title: `已更新本地已包含章节：${response.data.includedCount} 话`,
    });
    setIncludedTarget(null);
    setRefreshKey((value) => value + 1);
  };

  const handleConfirmDownload = async (
    item: MangaFollowSeries,
    chapterIds: string[]
  ) => {
    const response = await downloadMangaFollow({
      followId: item.followId,
      chapterIds,
    });
    toast.add({
      type: 'success',
      title: `已创建下载任务：${response.data.seriesTitle}（${response.data.chapterCount} 话）`,
    });
    setDownloadTarget(null);
    setRefreshKey((value) => value + 1);
  };

  return (
    <section className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.searchBar}>
          <Input
            value={keywordInput}
            showClear
            prefix={<IconSearch />}
            placeholder="筛选追更漫画标题、标签或描述"
            aria-label="筛选追更漫画"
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
            optionList={[
              { label: '全部', value: '' },
              { label: '有更新', value: 'pendingUpdate' },
            ]}
            aria-label="筛选追更状态"
            onChange={(value) =>
              setFilter(value === 'pendingUpdate' ? 'pendingUpdate' : '')
            }
          />
          <span className={styles.total}>共 {total} 部追更漫画</span>
          <Button
            icon={<IconSync />}
            loading={checking}
            disabled={updating}
            onClick={() => void handleCheckUpdates()}
          >
            检查更新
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
                  ? `发现 ${updateCheck.updates.length} 部漫画有最新章节`
                  : '没有发现可更新的章节'}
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
                  一键下载更新
                </Button>
              ) : null}
              <Button disabled={updating} onClick={() => setUpdateCheck(null)}>
                关闭
              </Button>
            </div>
          </div>
          {updateCheck.updates.length > 0 ? (
            <div className={styles.updateList}>
              {updateCheck.updates.map((item) => (
                <div key={item.followId} className={styles.updateItem}>
                  <Typography.Text
                    ellipsis={{ showTooltip: true }}
                    className={styles.updateItemTitle}
                  >
                    {item.title}
                  </Typography.Text>
                  <div className={styles.updateItemTags}>
                    <Tag size="small" color="blue">
                      {item.providerName}
                    </Tag>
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
                  key={item.followId}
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
          <span>正在读取追更列表…</span>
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
          <p>还没有追更漫画，可在“搜索在线”中添加追更</p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className={styles.list}>
          {items.map((item) => (
            <FollowCard
              key={item.followId}
              item={item}
              busy={pendingIds.has(item.followId) || updating}
              onOpenOnline={openOnline}
              onEditIncluded={setIncludedTarget}
              onDownload={setDownloadTarget}
              onDelete={(selected) => void handleDelete(selected)}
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

      {includedTarget ? (
        <ChapterSelectionModal
          title={`标记本地已包含 - ${includedTarget.title}`}
          description="勾选本地已经包含的章节，下载和更新时会跳过这些章节；在线章节多于已包含章节时会显示有更新。"
          provider={includedTarget.provider}
          seriesId={includedTarget.seriesId}
          initialSelectedIds={includedTarget.downloadedChapters.map(
            (chapter) => chapter.id
          )}
          confirmText="保存已包含章节"
          onClose={() => setIncludedTarget(null)}
          onConfirm={(chapterIds) =>
            handleConfirmIncluded(includedTarget.followId, chapterIds)
          }
        />
      ) : null}

      {downloadTarget ? (
        <ChapterSelectionModal
          title={`选择下载章节 - ${downloadTarget.title}`}
          description="请选择需要下载的章节，本地已包含的章节会自动跳过。"
          provider={downloadTarget.provider}
          seriesId={downloadTarget.seriesId}
          defaultSelectAll
          disabledChapterIds={downloadTarget.downloadedChapters.map(
            (chapter) => chapter.id
          )}
          confirmText="开始下载"
          onClose={() => setDownloadTarget(null)}
          onConfirm={(chapterIds) =>
            handleConfirmDownload(downloadTarget, chapterIds)
          }
        />
      ) : null}
    </section>
  );
}
