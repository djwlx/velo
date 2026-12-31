import { useEffect, useState } from 'react';
import {
  IconArrowLeft,
  IconDelete,
  IconEdit,
  IconFile,
  IconImage,
  IconLoading,
  IconSave,
  IconSearch,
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
  deleteMangaLibraryChapter,
  deleteMangaLibrarySeries,
  generateMangaLibraryKomgaData,
  generateMangaLibrarySeriesJson,
  getMangaLibrarySeries,
  getMangaLibraryStructure,
  renameMangaLibraryChapterFiles,
  updateMangaLibraryChapterComicInfo,
  updateMangaLibraryMetadata,
} from '@/services/manga';
import type {
  MangaLibraryChapter,
  MangaLibrarySeriesDetail,
  MangaLibraryStructure,
} from '@/services/manga';

import { LocalChapterList } from '../components/local-chapter-list';
import { LocalSeriesCover } from '../components/local-series-cover';
import { LocalSeriesStructure } from '../components/local-series-structure';
import { MetadataLookupModal } from '../components/metadata-lookup-modal';
import type { MangaMetadataSuggestion } from '../components/metadata-lookup-modal';
import { OrganizeModal } from '../components/organize-modal';
import { QualityCompareModal } from '../components/quality-compare-modal';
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
  const [lookupOpen, setLookupOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editAuthors, setEditAuthors] = useState<string[]>([]);
  const [editStatus, setEditStatus] = useState('');
  const [editPublisher, setEditPublisher] = useState('');
  const [saving, setSaving] = useState(false);
  const [structure, setStructure] = useState<MangaLibraryStructure | null>(
    null
  );
  const [structureLoading, setStructureLoading] = useState(false);
  const [generatingKomga, setGeneratingKomga] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [renamingFiles, setRenamingFiles] = useState(false);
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
          loadError instanceof Error ? loadError.message : '加载本地漫画失败'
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

  const applyMetadataSuggestion = (suggestion: MangaMetadataSuggestion) => {
    setEditTitle(suggestion.title);
    setEditDescription(suggestion.description);
    setEditTags(suggestion.tags);
    setEditAuthors(suggestion.authors);
    if (suggestion.status) setEditStatus(suggestion.status);
    toast.add({
      type: 'success',
      title: '已填入在线元数据，保存后写入本地文件',
    });
  };

  const closeDeleteConfirm = () => {
    if (!deleting) setDeleteTarget(null);
  };

  const handleRenameChapterFiles = async () => {
    if (!localSeriesId || renamingFiles) return;
    setRenamingFiles(true);
    try {
      const response = await renameMangaLibraryChapterFiles(localSeriesId);
      setDetail(response.data);
      setReloadKey((value) => value + 1);
      toast.add({
        type: 'success',
        title: '已按 ComicInfo 的 Number 修改章节文件名',
      });
      notifyMangaLibraryChanged();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setRenamingFiles(false);
    }
  };

  const handleGenerateSeriesJson = async (chapter: MangaLibraryChapter) => {
    if (!localSeriesId) return;
    const response = await generateMangaLibrarySeriesJson(
      localSeriesId,
      chapter.id
    );
    setDetail(response.data);
    setReloadKey((value) => value + 1);
    toast.add({
      type: 'success',
      title: '已根据 ComicInfo.xml 生成 series.json',
    });
    notifyMangaLibraryChanged();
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
        navigate('/manga/local');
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
          navigate('/manga/local');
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

  const handleSaveComicInfo = async (
    chapter: MangaLibraryChapter,
    xml: string
  ) => {
    const response = await updateMangaLibraryChapterComicInfo(chapter.id, xml);
    setDetail(response.data);
    setReloadKey((value) => value + 1);
    toast.add({
      type: 'success',
      title: 'ComicInfo.xml 已保存，已同步本地文件名和顺序',
    });
    notifyMangaLibraryChanged();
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

  const handleOrganized = (nextDetail: MangaLibrarySeriesDetail) => {
    setDetail(nextDetail);
    setOrganizeOpen(false);
    notifyMangaLibraryChanged();
    if (nextDetail.series.localSeriesId !== localSeriesId) {
      navigate(
        `/manga/series?localSeriesId=${encodeURIComponent(nextDetail.series.localSeriesId)}`,
        { replace: true }
      );
      return;
    }
    setReloadKey((value) => value + 1);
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

  const busy = saving || deleting || renamingFiles;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <Button
            className={styles.backButton}
            icon={<IconArrowLeft />}
            theme="borderless"
            onClick={() => navigate('/manga/local')}
          >
            返回本地漫画
          </Button>
          <div className={styles.titleBlock}>
            <h1>{detail?.series.title ?? '本地漫画'}</h1>
            {detail ? (
              <div className={styles.meta}>
                <Tag color="green">本地</Tag>
                <Tag color={detail.series.organized ? 'green' : 'orange'}>
                  {detail.series.organized ? '已整理' : '未整理'}
                </Tag>
                {detail.series.metadataMissing ? (
                  <Tag color="orange">缺少 series.json</Tag>
                ) : null}
                <Tag>共 {detail.series.chapterCount} 话</Tag>
              </div>
            ) : null}
          </div>
        </div>
        {detail ? (
          <Space wrap>
            <Button
              icon={<IconSave />}
              disabled={busy || editing}
              onClick={() => setOrganizeOpen(true)}
            >
              整理完成
            </Button>
            <Button
              icon={<IconEdit />}
              disabled={busy || editing}
              onClick={startEditing}
            >
              编辑元信息
            </Button>
            <Button
              icon={<IconDelete />}
              type="danger"
              disabled={busy || editing}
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
          <span>正在读取本地漫画…</span>
        </div>
      ) : null}
      {error ? <div className={styles.errorState}>{error}</div> : null}

      {detail ? (
        <>
          <section className={styles.overviewCard}>
            <LocalSeriesCover
              localSeriesId={detail.series.localSeriesId}
              coverPath={detail.series.localCoverPath}
              disabled={busy || editing || generatingKomga}
              onUpdated={handleCoverUpdated}
            />
            <div className={styles.overviewInfo}>
              {!detail.series.organized ? (
                <Typography.Text type="warning" size="small">
                  未整理：缺少封面或 series.json，可上传封面、编辑元信息或生成
                  Komga 数据。
                </Typography.Text>
              ) : null}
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
            </div>
          </section>

          {editing ? (
            <section className={styles.editorCard}>
              <div className={styles.editorHeader}>
                <Typography.Text strong>编辑元信息</Typography.Text>
                <Button
                  icon={<IconSearch />}
                  size="small"
                  disabled={saving}
                  onClick={() => setLookupOpen(true)}
                >
                  查询在线元数据
                </Button>
              </div>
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
                  保存到本地文件
                </Button>
              </div>
            </section>
          ) : null}

          <LocalSeriesStructure
            structure={structure}
            loading={structureLoading}
            generating={generatingKomga}
            disabled={busy || editing}
            onRefresh={() => setReloadKey((value) => value + 1)}
            onGenerate={() => void handleGenerateKomga()}
          />

          <section className={styles.chapterSection}>
            <div className={styles.chapterHeader}>
              <Typography.Text strong>章节列表</Typography.Text>
              <Space wrap>
                <Button
                  size="small"
                  icon={<IconFile />}
                  loading={renamingFiles}
                  disabled={busy || editing}
                  onClick={() => void handleRenameChapterFiles()}
                >
                  一键修改文件名
                </Button>
                <Button
                  size="small"
                  icon={<IconImage />}
                  disabled={busy || editing || detail.chapters.length === 0}
                  onClick={() => setQualityOpen(true)}
                >
                  画质对比
                </Button>
                <Typography.Text type="tertiary" size="small">
                  点击 ComicInfo 编辑 XML，保存后同步本地文件、文件名和章节顺序
                </Typography.Text>
              </Space>
            </div>
            <LocalChapterList
              chapters={detail.chapters}
              disabled={busy || editing}
              onPreview={handlePreviewChapter}
              onDelete={(chapter) =>
                setDeleteTarget({ type: 'chapter', chapter })
              }
              onSaveComicInfo={handleSaveComicInfo}
              onGenerateSeriesJson={handleGenerateSeriesJson}
            />
          </section>
        </>
      ) : null}

      <Modal
        visible={Boolean(deleteTarget)}
        centered
        width="min(92vw, 420px)"
        title={
          deleteTarget?.type === 'series' ? '删除本地漫画' : '删除本地漫画章节'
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
            》吗？将直接删除磁盘上的整个系列目录，删除后不可恢复。
          </Typography.Paragraph>
        ) : deleteTarget?.type === 'chapter' ? (
          <Typography.Paragraph>
            确定删除“{deleteTarget.chapter.title}
            ”吗？将直接删除磁盘上的章节文件，删除后不可恢复。
          </Typography.Paragraph>
        ) : null}
      </Modal>

      {organizeOpen && detail ? (
        <OrganizeModal
          localSeriesId={detail.series.localSeriesId}
          defaultTitle={detail.series.title}
          onClose={() => setOrganizeOpen(false)}
          onOrganized={handleOrganized}
        />
      ) : null}

      {qualityOpen && detail ? (
        <QualityCompareModal
          localSeriesId={detail.series.localSeriesId}
          defaultTitle={detail.series.title}
          chapters={detail.chapters}
          onClose={() => setQualityOpen(false)}
        />
      ) : null}

      {lookupOpen && detail ? (
        <MetadataLookupModal
          defaultTitle={editTitle || detail.series.title}
          onClose={() => setLookupOpen(false)}
          onApply={applyMetadataSuggestion}
        />
      ) : null}
    </main>
  );
}

export const LocalSeriesPage = withAuth(LocalSeriesPageContent, {
  permission: 'admin',
});

export default LocalSeriesPage;
