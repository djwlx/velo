import { useEffect, useState } from 'react';
import {
  IconDelete,
  IconEdit,
  IconEyeOpened,
  IconFile,
  IconSave,
} from '@douyinfe/semi-icons';
import { Button, Modal, Tag, TextArea, Typography } from '@douyinfe/semi-ui';

import type { MangaLibraryChapter } from '@/services/manga';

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

function ChapterRow({
  chapter,
  disabled,
  onPreview,
  onDelete,
  onShowComicInfo,
}: {
  chapter: MangaLibraryChapter;
  disabled: boolean;
  onPreview: (chapter: MangaLibraryChapter) => void;
  onDelete: (chapter: MangaLibraryChapter) => void;
  onShowComicInfo: (chapter: MangaLibraryChapter) => void;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.main}>
        <span className={styles.index}>{chapter.index}</span>
        <div className={styles.text}>
          <Typography.Text strong ellipsis={{ showTooltip: true }}>
            {chapter.title}
          </Typography.Text>
          <Typography.Text
            type="tertiary"
            size="small"
            ellipsis={{ showTooltip: true }}
            className={styles.meta}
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
          {chapter.comicInfo ? (
            <Typography.Text
              type="tertiary"
              size="small"
              ellipsis={{ showTooltip: true }}
              className={styles.meta}
            >
              {chapter.comicInfo.hasComicInfo
                ? [
                    chapter.comicInfo.series
                      ? `Series: ${chapter.comicInfo.series}`
                      : '',
                    chapter.comicInfo.number !== undefined
                      ? `#${chapter.comicInfo.number}`
                      : '',
                    chapter.comicInfo.title ?? '',
                    chapter.comicInfo.authors.length
                      ? chapter.comicInfo.authors.join(', ')
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'ComicInfo.xml 内容为空'
                : '缺少 ComicInfo.xml'}
            </Typography.Text>
          ) : null}
          {chapter.downloadError ? (
            <Typography.Text
              type="danger"
              size="small"
              ellipsis={{ showTooltip: true }}
              className={styles.meta}
            >
              {chapter.downloadError}
            </Typography.Text>
          ) : null}
        </div>
      </div>
      <div className={styles.actions}>
        {chapter.downloadStatus === 'done' && chapter.localPath ? (
          <Button
            size="small"
            theme="borderless"
            icon={<IconEyeOpened />}
            disabled={disabled}
            onClick={() => onPreview(chapter)}
          >
            预览
          </Button>
        ) : null}
        {chapter.localPath ? (
          <Button
            size="small"
            theme="borderless"
            icon={<IconFile />}
            disabled={disabled}
            onClick={() => onShowComicInfo(chapter)}
          >
            ComicInfo
          </Button>
        ) : null}
        <Button
          size="small"
          theme="borderless"
          type="danger"
          icon={<IconDelete />}
          disabled={disabled}
          aria-label={`删除 ${chapter.title}`}
          onClick={() => onDelete(chapter)}
        >
          删除
        </Button>
        <Tag size="small" color={chapterStatusColor(chapter.downloadStatus)}>
          {chapterStatusLabel(chapter.downloadStatus)}
        </Tag>
      </div>
    </div>
  );
}

export function LocalChapterList({
  chapters,
  disabled = false,
  onPreview,
  onDelete,
  onSaveComicInfo,
  onGenerateSeriesJson,
}: {
  chapters: MangaLibraryChapter[];
  disabled?: boolean;
  onPreview: (chapter: MangaLibraryChapter) => void;
  onDelete: (chapter: MangaLibraryChapter) => void;
  onSaveComicInfo: (chapter: MangaLibraryChapter, xml: string) => Promise<void>;
  onGenerateSeriesJson: (chapter: MangaLibraryChapter) => Promise<void>;
}) {
  const [comicInfoChapter, setComicInfoChapter] =
    useState<MangaLibraryChapter | null>(null);
  const [xml, setXml] = useState('');
  const [saving, setSaving] = useState(false);
  const [generatingJson, setGeneratingJson] = useState(false);

  useEffect(() => {
    if (!comicInfoChapter) {
      setXml('');
      return;
    }
    setXml(comicInfoChapter.comicInfo?.rawXml ?? '');
  }, [comicInfoChapter]);

  const originalXml = comicInfoChapter?.comicInfo?.rawXml ?? '';
  const dirty = xml !== originalXml;
  const busy = saving || generatingJson;

  const handleSaveComicInfo = async () => {
    if (!comicInfoChapter || busy || !dirty) return;
    setSaving(true);
    try {
      await onSaveComicInfo(comicInfoChapter, xml);
      setComicInfoChapter(null);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateSeriesJson = async () => {
    if (!comicInfoChapter || busy) return;
    setGeneratingJson(true);
    try {
      await onGenerateSeriesJson(comicInfoChapter);
      setComicInfoChapter(null);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setGeneratingJson(false);
    }
  };

  return (
    <div className={styles.list}>
      {chapters.map((chapter) => (
        <ChapterRow
          key={chapter.id}
          chapter={chapter}
          disabled={disabled}
          onPreview={onPreview}
          onDelete={onDelete}
          onShowComicInfo={setComicInfoChapter}
        />
      ))}
      <Modal
        visible={Boolean(comicInfoChapter)}
        centered
        width="min(92vw, 760px)"
        title={`编辑 ComicInfo.xml - ${comicInfoChapter?.title ?? ''}`}
        okText="保存并同步本地"
        cancelText="关闭"
        confirmLoading={saving}
        okButtonProps={{ icon: <IconEdit />, disabled: busy || !dirty }}
        onOk={() => void handleSaveComicInfo()}
        onCancel={() => {
          if (!busy) setComicInfoChapter(null);
        }}
      >
        <div className={styles.comicInfoModal}>
          {comicInfoChapter?.comicInfo?.hasComicInfo ? (
            <>
              <div className={styles.comicInfoFields}>
                {comicInfoChapter.comicInfo.series ? (
                  <Tag size="small">
                    Series: {comicInfoChapter.comicInfo.series}
                  </Tag>
                ) : null}
                {comicInfoChapter.comicInfo.title ? (
                  <Tag size="small">
                    Title: {comicInfoChapter.comicInfo.title}
                  </Tag>
                ) : null}
                {comicInfoChapter.comicInfo.number !== undefined ? (
                  <Tag size="small">
                    Number: {comicInfoChapter.comicInfo.number}
                  </Tag>
                ) : null}
                {comicInfoChapter.comicInfo.authors.length > 0 ? (
                  <Tag size="small" color="cyan">
                    Writer: {comicInfoChapter.comicInfo.authors.join(', ')}
                  </Tag>
                ) : null}
                {comicInfoChapter.comicInfo.status ? (
                  <Tag size="small" color="blue">
                    Status: {comicInfoChapter.comicInfo.status}
                  </Tag>
                ) : null}
              </div>
              <div className={styles.comicInfoToolbar}>
                <Typography.Text type="tertiary" size="small">
                  保存后会写回 cbz，并按 Number 重新排序、同步更新本地文件名。
                </Typography.Text>
                <Button
                  size="small"
                  icon={<IconSave />}
                  disabled={busy || dirty}
                  loading={generatingJson}
                  onClick={() => void handleGenerateSeriesJson()}
                >
                  生成 series.json
                </Button>
              </div>
              <TextArea
                value={xml}
                onChange={setXml}
                disabled={busy}
                autosize={{ minRows: 12, maxRows: 24 }}
                className={styles.comicInfoXml}
              />
            </>
          ) : (
            <Typography.Paragraph type="tertiary">
              该章节缺少 ComicInfo.xml
            </Typography.Paragraph>
          )}
        </div>
      </Modal>
    </div>
  );
}
