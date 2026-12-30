import { useState } from 'react';
import type { CSSProperties } from 'react';
import {
  IconDelete,
  IconEdit,
  IconEyeOpened,
  IconHandle,
} from '@douyinfe/semi-icons';
import { Button, Input, InputNumber, Tag, Typography } from '@douyinfe/semi-ui';
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS as dndKitCss } from '@dnd-kit/utilities';
import { clsx } from 'clsx';

import { toast } from '@/lib/toast';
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

function SortableChapterRow({
  chapter,
  chapterCount,
  disabled,
  onPreview,
  onDelete,
  onUpdate,
}: {
  chapter: MangaLibraryChapter;
  chapterCount: number;
  disabled: boolean;
  onPreview: (chapter: MangaLibraryChapter) => void;
  onDelete: (chapter: MangaLibraryChapter) => void;
  onUpdate: (
    chapter: MangaLibraryChapter,
    input: { title: string; index: number }
  ) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editIndex, setEditIndex] = useState(chapter.index);
  const [saving, setSaving] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: chapter.id, disabled: disabled || editing || saving });
  const dragStyle = {
    ...(transform
      ? { '--chapter-transform': dndKitCss.Transform.toString(transform) }
      : {}),
    ...(transition ? { '--chapter-transition': transition } : {}),
  } as CSSProperties;

  const startEditing = () => {
    if (disabled) return;
    setEditTitle(chapter.title);
    setEditIndex(chapter.index);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (saving) return;
    setEditing(false);
  };

  const handleSave = async () => {
    if (saving) return;
    const title = editTitle.trim();
    if (!title) {
      toast.add({ type: 'warning', title: '章节名称不能为空' });
      return;
    }
    if (
      !Number.isSafeInteger(editIndex) ||
      editIndex < 1 ||
      editIndex > chapterCount
    ) {
      toast.add({
        type: 'warning',
        title: `章节序号需在 1 到 ${chapterCount} 之间`,
      });
      return;
    }
    if (title === chapter.title && editIndex === chapter.index) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onUpdate(chapter, { title, index: editIndex });
      setEditing(false);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={setNodeRef}
      className={clsx(styles.row, isDragging && styles.dragging)}
      style={dragStyle}
    >
      <div className={styles.main}>
        <Button
          className={styles.dragHandle}
          size="small"
          theme="borderless"
          icon={<IconHandle />}
          disabled={disabled}
          aria-label={`拖动调整 ${chapter.title} 的顺序`}
          {...attributes}
          {...listeners}
        />
        {editing ? (
          <InputNumber
            className={styles.indexInput}
            size="small"
            min={1}
            max={chapterCount}
            precision={0}
            value={editIndex}
            disabled={saving}
            aria-label="章节序号"
            onChange={(value) => {
              const parsed = typeof value === 'number' ? value : Number(value);
              if (Number.isFinite(parsed)) setEditIndex(Math.trunc(parsed));
            }}
          />
        ) : (
          <span className={styles.index}>{chapter.index}</span>
        )}
        <div className={styles.text}>
          {editing ? (
            <Input
              className={styles.titleInput}
              size="small"
              value={editTitle}
              maxLength={300}
              disabled={saving}
              autoFocus
              placeholder="章节名称"
              aria-label="章节名称"
              onChange={setEditTitle}
              onEnterPress={() => void handleSave()}
            />
          ) : (
            <Typography.Text strong ellipsis={{ showTooltip: true }}>
              {chapter.title}
            </Typography.Text>
          )}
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
        {editing ? (
          <>
            <Button size="small" disabled={saving} onClick={cancelEditing}>
              取消
            </Button>
            <Button
              size="small"
              theme="solid"
              loading={saving}
              onClick={() => void handleSave()}
            >
              保存
            </Button>
          </>
        ) : (
          <>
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
            <Button
              size="small"
              theme="borderless"
              icon={<IconEdit />}
              disabled={disabled}
              aria-label={`编辑 ${chapter.title}`}
              onClick={startEditing}
            >
              编辑
            </Button>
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
            <Tag
              size="small"
              color={chapterStatusColor(chapter.downloadStatus)}
            >
              {chapterStatusLabel(chapter.downloadStatus)}
            </Tag>
          </>
        )}
      </div>
    </div>
  );
}

export function LocalChapterList({
  chapters,
  disabled = false,
  onPreview,
  onDelete,
  onUpdate,
  onReorder,
}: {
  chapters: MangaLibraryChapter[];
  disabled?: boolean;
  onPreview: (chapter: MangaLibraryChapter) => void;
  onDelete: (chapter: MangaLibraryChapter) => void;
  onUpdate: (
    chapter: MangaLibraryChapter,
    input: { title: string; index: number }
  ) => Promise<void>;
  onReorder: (chapters: MangaLibraryChapter[]) => void;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = chapters.findIndex((chapter) => chapter.id === active.id);
    const newIndex = chapters.findIndex((chapter) => chapter.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onReorder(arrayMove(chapters, oldIndex, newIndex));
  };

  return (
    <DndContext
      autoScroll
      sensors={sensors}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={chapters.map((chapter) => chapter.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className={styles.list}>
          {chapters.map((chapter) => (
            <SortableChapterRow
              key={chapter.id}
              chapter={chapter}
              chapterCount={chapters.length}
              disabled={disabled}
              onPreview={onPreview}
              onDelete={onDelete}
              onUpdate={onUpdate}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
