import { useEffect, useState } from 'react';
import {
  IconArrowLeft,
  IconDelete,
  IconDownload,
  IconEdit,
  IconLink,
  IconLoading,
  IconSync,
} from '@douyinfe/semi-icons';
import {
  Button,
  Input,
  Modal,
  Select,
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
  generateMangaLibraryKomgaData,
  getMangaLibrarySeries,
  getMangaLibraryStructure,
  reorderMangaLibraryChapters,
  scrapeMangaLibrarySeries,
  startMangaLibraryUpdates,
  unlinkMangaLibrarySeries,
  updateMangaLibraryChapter,
  updateMangaLibraryMetadata,
} from '@/services/manga';
import type {
  MangaLibraryChapter,
  MangaLibrarySeriesDetail,
  MangaLibraryStructure,
  MangaLibraryUpdateCheckResult,
} from '@/services/manga';

import { LocalChapterList } from '../components/local-chapter-list';
import { LocalSeriesCover } from '../components/local-series-cover';
import { LocalSeriesStructure } from '../components/local-series-structure';
import { ScrapeModal } from '../components/scrape-modal';
import { notifyMangaLibraryChanged } from '../events';
import styles from './index.module.scss';

const SERIES_STATUS_OPTIONS = [
  { label: '未设置', value: '' },
  { label: '连载中', value: 'ongoing' },
  { label: '已完结', value: 'completed' },
];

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
  const [editAuthors, setEditAuthors] = useState<string[]>([]);
  const [editStatus, setEditStatus] = useState('');
  const [editPublisher, setEditPublisher] = useState('');
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [structure, setStructure] = useState<MangaLibraryStructure | null>(
    null
  );
  const [structureLoading, setStructureLoading] = useState(false);
  const [generatingKomga, setGeneratingKomga] = useState(false);
  const [updateCheck, setUpdateCheck] =
    useState<MangaLibraryUpdateCheckResult | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [scrapeOpen, setScrapeOpen] = useState(false);
  const [scrapingSource, setScrapingSource] = useState<string | null>(null);
  const [unlinkingSource, setUnlinkingSource] = useState<string | null>(null);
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

  useEffect(() => {
    if (!localSeriesId) return;
    const controller = new AbortController();
    setStructureLoading(true);
    void getMangaLibraryStructure(localSeriesId, {
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setStructure(response.data);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setStructure(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setStructureLoading(false);
      });
    return () => controller.abort();
  }, [localSeriesId, reloadKey]);

  const startEditing = () => {
    if (!detail) return;
    setEditTitle(detail.series.title);
    setEditDescription(detail.series.description);
    setEditTags([...detail.series.tags]);
    setEditAuthors([...detail.series.authors]);
    setEditStatus(detail.series.status);
    setEditPublisher(detail.series.publisher);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (saving) return;
    setEditing(false);
  };

  const closeDeleteConfirm = () => {
    if (!deleting) setDeleteTarget(null);
  };

  const handleScrapeSource = async (
    source: MangaLibrarySeriesDetail['series']['sources'][number]
  ) => {
    if (!localSeriesId || source.provider === 'local' || scrapingSource) return;
    const key = `${source.provider}:${source.seriesId}`;
    setScrapingSource(key);
    try {
      const response = await scrapeMangaLibrarySeries({
        localSeriesId,
        provider: source.provider,
        seriesId: source.seriesId,
      });
      setDetail(response.data);
      setUpdateCheck(null);
      toast.add({ type: 'success', title: '已重新刮削并同步到本地文件' });
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setScrapingSource(null);
    }
  };

  const handleUnlinkSource = async (
    source: MangaLibrarySeriesDetail['series']['sources'][number]
  ) => {
    if (!localSeriesId || source.provider === 'local' || unlinkingSource)
      return;
    const key = `${source.provider}:${source.seriesId}`;
    setUnlinkingSource(key);
    try {
      await unlinkMangaLibrarySeries({
        localSeriesId,
        provider: source.provider,
        seriesId: source.seriesId,
      });
      toast.add({ type: 'success', title: '已取消关联，不再自动检查更新' });
      setUpdateCheck(null);
      setReloadKey((value) => value + 1);
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setUnlinkingSource(null);
    }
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
        setUpdateCheck(null);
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
    await updateMangaLibraryChapter(chapter.id, input);
    setReloadKey((value) => value + 1);
    setUpdateCheck(null);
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
      setReloadKey((value) => value + 1);
      setUpdateCheck(null);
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
          authors: editAuthors.map((author) => author.trim()).filter(Boolean),
          status: editStatus,
          publisher: editPublisher.trim(),
        }
      );
      setDetail(response.data);
      setEditing(false);
      setReloadKey((value) => value + 1);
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

  const handleCoverUpdated = (nextDetail: MangaLibrarySeriesDetail) => {
    setDetail(nextDetail);
    setReloadKey((value) => value + 1);
    notifyMangaLibraryChanged();
  };

  const handleGenerateKomga = async () => {
    if (!localSeriesId || generatingKomga) return;
    setGeneratingKomga(true);
    try {
      const response = await generateMangaLibraryKomgaData(localSeriesId);
      const result = response.data;
      setStructure(result.structure);
      setReloadKey((value) => value + 1);
      toast.add({
        type: 'success',
        title: `已生成 Komga 数据：series.json${
          result.cover ? '、cover.jpg' : ''
        }，更新 ${result.updatedChapters} 话 ComicInfo.xml`,
      });
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setGeneratingKomga(false);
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
                {detail.series.localChapterCount > 0 ? (
                  <Tag color="green">
                    本地文件 {detail.series.localChapterCount}/
                    {detail.series.chapterCount}
                  </Tag>
                ) : null}
                {detail.series.sources.length > 1 ? (
                  <Tag color="cyan">{detail.series.sources.length} 个来源</Tag>
                ) : null}
                <Tag>共 {detail.series.chapterCount} 话</Tag>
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
              icon={<IconLink />}
              disabled={
                busy ||
                editing ||
                checking ||
                updating ||
                Boolean(scrapingSource) ||
                Boolean(unlinkingSource)
              }
              onClick={() => setScrapeOpen(true)}
            >
              刮削 / 关联来源
            </Button>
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
              disabled={
                busy ||
                editing ||
                updating ||
                detail.series.sources.length === 0
              }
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
          <section className={styles.overviewCard}>
            <LocalSeriesCover
              localSeriesId={detail.series.localSeriesId}
              coverPath={detail.series.localCoverPath}
              coverUrl={detail.series.coverUrl}
              disabled={
                busy || editing || checking || updating || generatingKomga
              }
              onUpdated={handleCoverUpdated}
            />
            <div className={styles.overviewInfo}>
              {detail.series.description ? (
                <Typography.Paragraph
                  type="tertiary"
                  size="small"
                  ellipsis={{ rows: 4, expandable: true, collapsible: true }}
                >
                  {detail.series.description}
                </Typography.Paragraph>
              ) : null}
              {detail.series.status ||
              detail.series.authors.length > 0 ||
              detail.series.publisher ? (
                <div className={styles.tags}>
                  {detail.series.status ? (
                    <Tag
                      size="small"
                      color={
                        detail.series.status === 'completed' ? 'green' : 'blue'
                      }
                    >
                      {detail.series.status === 'completed'
                        ? '已完结'
                        : '连载中'}
                    </Tag>
                  ) : null}
                  {detail.series.authors.length > 0 ? (
                    <Tag size="small" color="cyan">
                      作者：{detail.series.authors.join('、')}
                    </Tag>
                  ) : null}
                  {detail.series.publisher ? (
                    <Tag size="small" color="white">
                      出版社：{detail.series.publisher}
                    </Tag>
                  ) : null}
                </div>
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
              <div className={styles.sources}>
                <Typography.Text type="tertiary" size="small">
                  在线来源
                </Typography.Text>
                {detail.series.sources.length > 0 ? (
                  detail.series.sources.map((source) => {
                    const key = `${source.provider}:${source.seriesId}`;
                    if (source.provider === 'local') {
                      return (
                        <Tag key={key} size="small" color="green">
                          {source.providerName || '本地'}
                        </Tag>
                      );
                    }
                    return (
                      <div key={key} className={styles.sourceItem}>
                        <Tag size="small" color="blue">
                          {source.providerName}
                        </Tag>
                        <Typography.Text
                          type="tertiary"
                          size="small"
                          ellipsis={{ showTooltip: true }}
                          className={styles.sourceTitle}
                        >
                          {source.title}
                        </Typography.Text>
                        <Button
                          size="small"
                          theme="borderless"
                          loading={scrapingSource === key}
                          disabled={
                            Boolean(scrapingSource) ||
                            Boolean(unlinkingSource) ||
                            checking ||
                            updating ||
                            editing
                          }
                          onClick={() => void handleScrapeSource(source)}
                        >
                          重新刮削
                        </Button>
                        <Button
                          size="small"
                          theme="borderless"
                          type="danger"
                          loading={unlinkingSource === key}
                          disabled={
                            Boolean(scrapingSource) ||
                            Boolean(unlinkingSource) ||
                            checking ||
                            updating ||
                            editing
                          }
                          onClick={() => void handleUnlinkSource(source)}
                        >
                          取消关联
                        </Button>
                      </div>
                    );
                  })
                ) : (
                  <Typography.Text type="tertiary" size="small">
                    尚未关联在线来源，关联并刮削后才会检查更新与自动追更
                  </Typography.Text>
                )}
              </div>
            </div>
          </section>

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
              <div className={styles.editorRow}>
                <div className={styles.editorField}>
                  <Typography.Text type="tertiary" size="small">
                    作者
                  </Typography.Text>
                  <TagInput
                    value={editAuthors}
                    onChange={setEditAuthors}
                    separator=","
                    addOnBlur
                    showClear
                    max={20}
                    maxLength={100}
                    disabled={saving}
                    placeholder="输入作者后回车"
                    aria-label="漫画作者"
                  />
                </div>
                <div className={styles.editorField}>
                  <Typography.Text type="tertiary" size="small">
                    连载状态
                  </Typography.Text>
                  <Select
                    value={editStatus}
                    optionList={SERIES_STATUS_OPTIONS}
                    disabled={saving}
                    aria-label="连载状态"
                    onChange={(value) =>
                      setEditStatus(typeof value === 'string' ? value : '')
                    }
                  />
                </div>
              </div>
              <div className={styles.editorField}>
                <Typography.Text type="tertiary" size="small">
                  出版社
                </Typography.Text>
                <Input
                  value={editPublisher}
                  onChange={setEditPublisher}
                  maxLength={200}
                  disabled={saving}
                  placeholder="出版社"
                  aria-label="出版社"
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
          ) : null}

          <LocalSeriesStructure
            structure={structure}
            loading={structureLoading}
            generating={generatingKomga}
            disabled={busy || editing || checking || updating}
            onRefresh={() => setReloadKey((value) => value + 1)}
            onGenerate={() => void handleGenerateKomga()}
          />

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
            {detail && detail.series.localChapterCount > 0
              ? `确定从本地库移除《${detail.series.title}》吗？只移除库中记录与来源关联，不会删除磁盘上的本地文件。`
              : `确定删除《${detail?.series.title ?? ''}》的本地记录和已下载文件吗？删除后不可恢复。`}
          </Typography.Paragraph>
        ) : deleteTarget?.type === 'chapter' ? (
          <Typography.Paragraph>
            {deleteTarget.chapter.origin === 'local'
              ? `确定从本地库移除“${deleteTarget.chapter.title}”吗？不会删除磁盘上的本地文件。`
              : `确定删除“${deleteTarget.chapter.title}”的本地记录和文件吗？删除后不可恢复。`}
          </Typography.Paragraph>
        ) : null}
      </Modal>

      {scrapeOpen && detail ? (
        <ScrapeModal
          localSeriesId={detail.series.localSeriesId}
          defaultTitle={detail.series.title}
          onClose={() => setScrapeOpen(false)}
          onLinked={(nextDetail) => {
            setDetail(nextDetail);
            setScrapeOpen(false);
            setUpdateCheck(null);
            notifyMangaLibraryChanged();
          }}
        />
      ) : null}
    </main>
  );
}

export const LocalSeriesPage = withAuth(LocalSeriesPageContent, {
  permission: 'admin',
});

export default LocalSeriesPage;
