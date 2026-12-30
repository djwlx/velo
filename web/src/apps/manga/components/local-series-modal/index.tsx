import { useEffect, useState } from 'react';
import { IconEdit, IconEyeOpened, IconLoading } from '@douyinfe/semi-icons';
import {
  Button,
  Input,
  Modal,
  Tag,
  TagInput,
  TextArea,
  Typography,
} from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import {
  getMangaLibrarySeries,
  updateMangaLibraryMetadata,
} from '@/services/manga';
import type {
  MangaLibraryChapter,
  MangaLibrarySeriesDetail,
} from '@/services/manga';

import { MangaPreviewModal } from '../manga-preview-modal';
import styles from './index.module.scss';

const QUALITY_LABELS: Record<string, string> = {
  original: '原图',
  high: '高清',
  medium: '标清',
  low: '低清',
  resampled: '1280x',
};

function qualityLabel(quality: string) {
  return (
    QUALITY_LABELS[quality] ?? (/^\d+$/.test(quality) ? `${quality}x` : quality)
  );
}

function formatFileSize(size?: number) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function chapterStatusColor(status: string) {
  if (status === 'done') return 'green';
  if (status === 'failed') return 'red';
  if (status === 'downloading') return 'blue';
  return 'grey';
}

function chapterStatusLabel(status: string) {
  if (status === 'done') return '已保存';
  if (status === 'failed') return '失败';
  if (status === 'downloading') return '下载中';
  return '等待';
}

export function LocalSeriesModal({
  provider,
  seriesId,
  onClose,
  onUpdated,
}: {
  provider: MangaLibrarySeriesDetail['series']['provider'];
  seriesId: string;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const [detail, setDetail] = useState<MangaLibrarySeriesDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [previewChapter, setPreviewChapter] =
    useState<MangaLibraryChapter | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void getMangaLibrarySeries(provider, seriesId, {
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
  }, [provider, seriesId]);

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
        detail.series.provider,
        detail.series.seriesId,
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
      onUpdated?.();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        visible
        centered
        width="min(92vw, 760px)"
        title={detail?.series.title ?? '本地漫画'}
        footer={null}
        className={styles.modal}
        onCancel={() => {
          if (!saving) onClose();
        }}
      >
        <div className={styles.body}>
          {loading ? (
            <div className={styles.loadingState}>
              <IconLoading spin />
              <span>正在加载章节…</span>
            </div>
          ) : null}
          {error ? <div className={styles.errorState}>{error}</div> : null}
          {detail ? (
            <div className={styles.content}>
              <div className={styles.summary}>
                <div className={styles.meta}>
                  <Tag size="small" color="blue">
                    {detail.series.providerName}
                  </Tag>
                  <Tag size="small">
                    {detail.series.downloadedCount}/{detail.series.chapterCount}{' '}
                    话已保存
                  </Tag>
                  {detail.series.failedCount > 0 ? (
                    <Tag size="small" color="red">
                      {detail.series.failedCount} 话失败
                    </Tag>
                  ) : null}
                  {!editing ? (
                    <Button
                      className={styles.editButton}
                      size="small"
                      theme="borderless"
                      icon={<IconEdit />}
                      onClick={startEditing}
                    >
                      编辑元信息
                    </Button>
                  ) : null}
                </div>
                {editing ? (
                  <div className={styles.editor}>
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
                        autosize={{ minRows: 2, maxRows: 6 }}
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
                  </div>
                ) : (
                  <>
                    {detail.series.description ? (
                      <Typography.Paragraph
                        type="tertiary"
                        size="small"
                        ellipsis={{
                          rows: 3,
                          expandable: true,
                          collapsible: true,
                        }}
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
                  </>
                )}
              </div>
              <div className={styles.chapterList}>
                {detail.chapters.map((chapter) => (
                  <div key={chapter.id} className={styles.chapterRow}>
                    <div className={styles.chapterMain}>
                      <span className={styles.chapterIndex}>
                        {chapter.index}
                      </span>
                      <div className={styles.chapterText}>
                        <Typography.Text
                          strong
                          ellipsis={{ showTooltip: true }}
                        >
                          {chapter.title}
                        </Typography.Text>
                        <Typography.Text
                          type="tertiary"
                          size="small"
                          ellipsis={{ showTooltip: true }}
                          className={styles.chapterMeta}
                        >
                          {[
                            chapter.pageCount ? `${chapter.pageCount} 页` : '',
                            qualityLabel(chapter.quality),
                            formatFileSize(chapter.fileSize),
                            chapter.localPath ?? '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Typography.Text>
                        {chapter.downloadError ? (
                          <Typography.Text
                            type="danger"
                            size="small"
                            ellipsis={{ showTooltip: true }}
                            className={styles.chapterMeta}
                          >
                            {chapter.downloadError}
                          </Typography.Text>
                        ) : null}
                      </div>
                    </div>
                    <div className={styles.chapterActions}>
                      {chapter.downloadStatus === 'done' &&
                      chapter.localPath ? (
                        <Button
                          size="small"
                          theme="borderless"
                          icon={<IconEyeOpened />}
                          onClick={() => setPreviewChapter(chapter)}
                        >
                          预览
                        </Button>
                      ) : null}
                      <Tag
                        size="small"
                        color={chapterStatusColor(chapter.downloadStatus)}
                      >
                        {chapterStatusLabel(chapter.downloadStatus)}
                      </Tag>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
      {previewChapter ? (
        <MangaPreviewModal
          chapterId={previewChapter.id}
          title={previewChapter.title}
          onClose={() => setPreviewChapter(null)}
        />
      ) : null}
    </>
  );
}
