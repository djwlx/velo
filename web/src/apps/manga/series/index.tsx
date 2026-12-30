import { useEffect, useState } from 'react';
import {
  IconArrowLeft,
  IconDelete,
  IconDownload,
  IconEdit,
  IconLoading,
  IconSync,
} from '@douyinfe/semi-icons';
import {
  Button,
  Input,
  Modal,
  Space,
  Tag,
  TagInput,
  TextArea,
  Typography,
} from '@douyinfe/semi-ui';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  checkMangaLibrarySeriesUpdates,
  deleteMangaLibraryChapter,
  deleteMangaLibrarySeries,
  getMangaLibrarySeries,
  reorderMangaLibraryChapters,
  startMangaLibraryUpdates,
  updateMangaLibraryChapter,
  updateMangaLibraryMetadata,
} from '@/services/manga';
import type {
  MangaLibraryChapter,
  MangaLibrarySeriesDetail,
  MangaLibraryUpdateCheckResult,
} from '@/services/manga';

import { LocalChapterList } from '../components/local-chapter-list';
import { notifyMangaLibraryChanged } from '../events';
import styles from './index.module.scss';

function LocalSeriesPageContent() {
  const [, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const localSeriesId = searchParams.get('localSeriesId')?.trim() ?? '';
  const [detail, setDetail] = useState<MangaLibrarySeriesDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateCheck, setUpdateCheck] =
    useState<MangaLibraryUpdateCheckResult | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'series' }
    | { type: 'chapter'; chapter: MangaLibraryChapter }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!localSeriesId) {
      setLoading(false);
      setError('缺少本地漫画标识');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void getMangaLibrarySeries(localSeriesId, {
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setDetail(response.data);
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : '加载章节失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [localSeriesId, reloadKey]);

  const startEditing = () => {
    if (!detail) return;
    setEditTitle(detail.series.title);
    setEditDescription(detail.series.description);
    setEditTags([...detail.series.tags]);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (saving) return;
    setEditing(false);
  };

  const closeDeleteConfirm = () => {
    if (!deleting) setDeleteTarget(null);
  };

  const handleCheckUpdates = async () => {
    if (!localSeriesId || checking || updating) return;
    setChecking(true);
    try {
      const response = await checkMangaLibrarySeriesUpdates(localSeriesId);
      const result = response.data;
      setUpdateCheck(result);
      const newChapterCount = result.updates.reduce(
        (sum, item) => sum + item.newChapterCount,
        0
      );
      if (newChapterCount > 0) {
        toast.add({
          type: 'success',
          title: `检测到 ${newChapterCount} 话更新`,
        });
      } else if (result.failures.length > 0) {
        toast.add({
          type: 'warning',
          title: `检查完成，但有 ${result.failures.length} 个来源检查失败`,
        });
      } else if (result.skipped > 0) {
        toast.add({
          type: 'success',
          title: '检查完成，本地来源已跳过在线检查',
        });
      } else {
        toast.add({ type: 'success', title: '该漫画已是最新' });
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setChecking(false);
    }
  };

  const handleUpdate = async () => {
    if (
      !localSeriesId ||
      updating ||
      checking ||
      !updateCheck?.updates.length
    ) {
      return;
    }
    setUpdating(true);
    try {
      const response = await startMangaLibraryUpdates([{ localSeriesId }]);
      const { started, failed } = response.data;
      if (failed.length > 0) {
        toast.add({
          type: 'warning',
          title: `启动更新失败${failed[0] ? `：${failed[0].message}` : ''}`,
        });
      }
      if (started.length > 0) {
        toast.add({ type: 'success', title: '已创建更新任务' });
        notifyMangaLibraryChanged();
        setReloadKey((value) => value + 1);
        setUpdateCheck((current) =>
          current ? { ...current, updates: [] } : current
        );
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!detail || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'series') {
        await deleteMangaLibrarySeries(detail.series.localSeriesId);
        toast.add({
          type: 'success',
          title: `已删除本地漫画：${detail.series.title}`,
        });
        setDeleteTarget(null);
        notifyMangaLibraryChanged();
        navigate('/manga');
      } else {
        const chapter = deleteTarget.chapter;
        await deleteMangaLibraryChapter(chapter.id);
        toast.add({
          type: 'success',
          title: `已删除：${chapter.title}`,
        });
        setDeleteTarget(null);
        notifyMangaLibraryChanged();
        if (detail.chapters.length <= 1) {
          navigate('/manga');
        } else {
          setReloadKey((value) => value + 1);
        }
      }
    } catch {
      // 请求层已经提示错误。
    } finally {
      setDeleting(false);
    }
  };

  const handleUpdateChapter = async (
    chapter: MangaLibraryChapter,
    input: { title: string; index: number }
  ) => {
    if (!detail) return;
    const response = await updateMangaLibraryChapter(chapter.id, input);
    if (input.index !== chapter.index) {
      setReloadKey((value) => value + 1);
    } else {
      setDetail((current) =>
        current
          ? {
              ...current,
              chapters: current.chapters.map((item) =>
                item.id === chapter.id
                  ? {
                      ...item,
                      title: response.data.title,
                      index: response.data.index,
                    }
                  : item
              ),
            }
          : current
      );
    }
    toast.add({ type: 'success', title: '章节信息已更新' });
    notifyMangaLibraryChanged();
  };

  const handleReorderChapters = async (nextChapters: MangaLibraryChapter[]) => {
    if (!detail || reordering) return;
    const previous = detail.chapters;
    const normalized = nextChapters.map((chapter, index) => ({
      ...chapter,
      index: index + 1,
    }));
    setDetail((current) =>
      current ? { ...current, chapters: normalized } : current
    );
    setReordering(true);
    try {
      await reorderMangaLibraryChapters(
        detail.series.localSeriesId,
        normalized.map((chapter) => chapter.id)
      );
      toast.add({ type: 'success', title: '章节顺序已保存' });
      notifyMangaLibraryChanged();
    } catch {
      setDetail((current) =>
        current ? { ...current, chapters: previous } : current
      );
    } finally {
      setReordering(false);
    }
  };

  const handleSave = async () => {
    if (!detail || saving) return;
    const title = editTitle.trim();
    if (!title) {
      toast.add({ type: 'warning', title: '漫画标题不能为空' });
      return;
    }
    setSaving(true);
    try {
      const response = await updateMangaLibraryMetadata(
        detail.series.localSeriesId,
        {
          title,
          description: editDescription.trim(),
          tags: editTags.map((tag) => tag.trim()).filter(Boolean),
        }
      );
      setDetail(response.data);
      setEditing(false);
      toast.add({
        type: 'success',
        title: '元信息已保存并同步到本地文件',
      });
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewChapter = (chapter: MangaLibraryChapter) => {
    const params = new URLSearchParams({
      localChapterId: String(chapter.id),
      title: chapter.title,
      from: `/manga/series?localSeriesId=${encodeURIComponent(localSeriesId)}`,
    });
    navigate(`/manga/preview?${params.toString()}`);
  };

  const busy = saving || deleting || reordering;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <Button
            icon={<IconArrowLeft />}
            theme="borderless"
            onClick={() => navigate('/manga')}
          >
            返回本地漫画
          </Button>
          <div className={styles.titleBlock}>
            <h1>{detail?.series.title ?? '本地漫画'}</h1>
            {detail ? (
              <div className={styles.meta}>
                <Tag color="blue">{detail.series.providerName}</Tag>
                {detail.series.sources.length > 1 ? (
                  <Tag color="cyan">{detail.series.sources.length} 个来源</Tag>
                ) : null}
                <Tag>
                  {detail.series.downloadedCount}/{detail.series.chapterCount}{' '}
                  话已保存
                </Tag>
                {detail.series.failedCount > 0 ? (
                  <Tag color="red">{detail.series.failedCount} 话失败</Tag>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        {detail ? (
          <Space wrap>
            <Button
              icon={<IconEdit />}
              disabled={busy || editing || checking || updating}
              onClick={startEditing}
            >
              编辑元信息
            </Button>
            <Button
              icon={<IconSync />}
              loading={checking}
              disabled={busy || editing || updating}
              onClick={() => void handleCheckUpdates()}
            >
              检查更新
            </Button>
            <Button
              icon={<IconDelete />}
              type="danger"
              disabled={busy || editing || checking || updating}
              onClick={() => setDeleteTarget({ type: 'series' })}
            >
              删除整部
            </Button>
          </Space>
        ) : null}
      </header>

      {loading ? (
        <div className={styles.statusState}>
          <IconLoading spin />
          <span>正在加载章节…</span>
        </div>
      ) : null}
      {error ? <div className={styles.errorState}>{error}</div> : null}

      {detail ? (
        <>
          {editing ? (
            <section className={styles.editorCard}>
              <div className={styles.editorField}>
                <Typography.Text type="tertiary" size="small">
                  标题
                </Typography.Text>
                <Input
                  value={editTitle}
                  onChange={setEditTitle}
                  maxLength={300}
                  disabled={saving}
                  placeholder="漫画标题"
                  aria-label="漫画标题"
                />
              </div>
              <div className={styles.editorField}>
                <Typography.Text type="tertiary" size="small">
                  简介
                </Typography.Text>
                <TextArea
                  value={editDescription}
                  onChange={setEditDescription}
                  maxLength={10000}
                  disabled={saving}
                  autosize={{ minRows: 3, maxRows: 8 }}
                  placeholder="漫画简介"
                  aria-label="漫画简介"
                />
              </div>
              <div className={styles.editorField}>
                <Typography.Text type="tertiary" size="small">
                  标签
                </Typography.Text>
                <TagInput
                  value={editTags}
                  onChange={setEditTags}
                  separator=","
                  addOnBlur
                  showClear
                  max={100}
                  maxLength={50}
                  disabled={saving}
                  placeholder="输入标签后回车"
                  aria-label="漫画标签"
                />
              </div>
              <div className={styles.editorActions}>
                <Button onClick={cancelEditing} disabled={saving}>
                  取消
                </Button>
                <Button
                  theme="solid"
                  loading={saving}
                  onClick={() => void handleSave()}
                >
                  保存
                </Button>
              </div>
            </section>
          ) : (
            <section className={styles.summaryCard}>
              {detail.series.description ? (
                <Typography.Paragraph
                  type="tertiary"
                  size="small"
                  ellipsis={{ rows: 4, expandable: true, collapsible: true }}
                >
                  {detail.series.description}
                </Typography.Paragraph>
              ) : null}
              {detail.series.tags.length > 0 ? (
                <div className={styles.tags}>
                  {detail.series.tags.map((tag) => (
                    <Tag key={tag} size="small" color="white">
                      {tag}
                    </Tag>
                  ))}
                </div>
              ) : null}
              {detail.series.sources.length > 1 ? (
                <div className={styles.sources}>
                  <Typography.Text type="tertiary" size="small">
                    包含来源
                  </Typography.Text>
                  {detail.series.sources.map((source) => (
                    <Tag
                      key={`${source.provider}:${source.seriesId}`}
                      size="small"
                      color="blue"
                    >
                      {source.providerName}
                    </Tag>
                  ))}
                </div>
              ) : null}
            </section>
          )}

          {updateCheck &&
          (updateCheck.updates.length > 0 ||
            updateCheck.failures.length > 0) ? (
            <section className={styles.updatePanel}>
              <div className={styles.updateHeader}>
                <div className={styles.updateTitle}>
                  <Typography.Text strong>
                    {updateCheck.updates.length > 0
                      ? `发现 ${updateCheck.updates.reduce(
                          (sum, item) => sum + item.newChapterCount,
                          0
                        )} 话更新`
                      : '没有发现可更新的章节'}
                  </Typography.Text>
                  {updateCheck.failures.length > 0 ? (
                    <Typography.Text type="warning" size="small">
                      {updateCheck.failures.length} 个来源检查失败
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
                      onClick={() => void handleUpdate()}
                    >
                      更新
                    </Button>
                  ) : null}
                  <Button
                    disabled={updating}
                    onClick={() => setUpdateCheck(null)}
                  >
                    关闭
                  </Button>
                </div>
              </div>
              {updateCheck.updates.length > 0 ? (
                <div className={styles.updateList}>
                  {updateCheck.updates.flatMap((item) =>
                    item.sources.map((source) => (
                      <div
                        key={`${source.provider}:${source.seriesId}`}
                        className={styles.updateItem}
                      >
                        <Typography.Text
                          ellipsis={{ showTooltip: true }}
                          className={styles.updateItemTitle}
                        >
                          {source.providerName}
                        </Typography.Text>
                        <Tag size="small" color="green">
                          新增 {source.newChapterCount} 话
                        </Tag>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
              {updateCheck.failures.length > 0 ? (
                <div className={styles.updateFailures}>
                  {updateCheck.failures.map((item) => (
                    <Typography.Text
                      key={`${item.provider}:${item.seriesId}`}
                      type="danger"
                      size="small"
                    >
                      {item.provider}：{item.message}
                    </Typography.Text>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          <section className={styles.chapterSection}>
            <div className={styles.chapterHeader}>
              <Typography.Text strong>章节列表</Typography.Text>
              <Typography.Text type="tertiary" size="small">
                拖动左侧手柄调整顺序，点击“编辑”修改章节序号和名称
              </Typography.Text>
            </div>
            <LocalChapterList
              chapters={detail.chapters}
              disabled={busy || checking || updating}
              onPreview={handlePreviewChapter}
              onDelete={(chapter) =>
                setDeleteTarget({ type: 'chapter', chapter })
              }
              onUpdate={handleUpdateChapter}
              onReorder={(chapters) => void handleReorderChapters(chapters)}
            />
          </section>
        </>
      ) : null}

      <Modal
        visible={Boolean(deleteTarget)}
        centered
        width="min(92vw, 420px)"
        title={
          deleteTarget?.type === 'series'
            ? '删除整部本地漫画'
            : '删除本地漫画章节'
        }
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={closeDeleteConfirm}
        onOk={() => void handleConfirmDelete()}
      >
        {deleteTarget?.type === 'series' ? (
          <Typography.Paragraph>
            确定删除《{detail?.series.title ?? ''}
            》的本地记录和已下载文件吗？删除后不可恢复。
          </Typography.Paragraph>
        ) : deleteTarget?.type === 'chapter' ? (
          <Typography.Paragraph>
            确定删除“{deleteTarget.chapter.title}
            ”的本地记录和文件吗？删除后不可恢复。
          </Typography.Paragraph>
        ) : null}
      </Modal>
    </main>
  );
}

export const LocalSeriesPage = withAuth(LocalSeriesPageContent, {
  permission: 'admin',
});

export default LocalSeriesPage;
