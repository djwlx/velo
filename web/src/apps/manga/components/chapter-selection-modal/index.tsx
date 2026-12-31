import { useEffect, useMemo, useState } from 'react';
import { IconLoading } from '@douyinfe/semi-icons';
import { Button, Checkbox, Modal, Tag, Typography } from '@douyinfe/semi-ui';

import { getMangaChapters } from '@/services/manga';
import type { MangaChapter, MangaProviderKey } from '@/services/manga';

import styles from './index.module.scss';

export function ChapterSelectionModal({
  title,
  description,
  provider,
  seriesId,
  confirmText = '确定',
  initialSelectedIds,
  defaultSelectAll = false,
  disabledChapterIds = [],
  onClose,
  onConfirm,
}: {
  title: string;
  description?: string;
  provider: MangaProviderKey;
  seriesId: string;
  confirmText?: string;
  initialSelectedIds?: string[];
  defaultSelectAll?: boolean;
  disabledChapterIds?: string[];
  onClose: () => void;
  onConfirm: (
    chapterIds: string[],
    chapters: MangaChapter[]
  ) => Promise<void> | void;
}) {
  const [chapters, setChapters] = useState<MangaChapter[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const disabledSet = useMemo(
    () => new Set(disabledChapterIds),
    [disabledChapterIds]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void getMangaChapters(provider, seriesId, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        const list = response.data.chapters;
        setChapters(list);
        const available = new Set(
          list
            .filter((chapter) => !disabledSet.has(chapter.id))
            .map((chapter) => chapter.id)
        );
        if (defaultSelectAll) {
          setSelectedIds(available);
        } else {
          setSelectedIds(
            new Set(
              (initialSelectedIds ?? []).filter((id) => available.has(id))
            )
          );
        }
      })
      .catch((loadError) => {
        if (controller.signal.aborted) return;
        setChapters([]);
        setError(
          loadError instanceof Error ? loadError.message : '加载远程章节失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // 打开弹窗时只初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, seriesId]);

  const selectableChapters = useMemo(
    () => chapters.filter((chapter) => !disabledSet.has(chapter.id)),
    [chapters, disabledSet]
  );
  const allSelected =
    selectableChapters.length > 0 &&
    selectableChapters.every((chapter) => selectedIds.has(chapter.id));

  const toggleChapter = (chapterId: string) => {
    if (disabledSet.has(chapterId)) return;
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (submitting || loading || error || selectedIds.size === 0) return;
    setSubmitting(true);
    try {
      await onConfirm([...selectedIds], chapters);
    } catch {
      // 请求层已经提示错误，保留弹窗供调整后重试。
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      centered
      width="min(94vw, 760px)"
      title={title}
      okText={confirmText}
      cancelText="取消"
      confirmLoading={submitting}
      okButtonProps={{
        disabled: loading || Boolean(error) || selectedIds.size === 0,
      }}
      closable={!submitting}
      maskClosable={!submitting}
      onOk={() => void handleConfirm()}
      onCancel={() => {
        if (!submitting) onClose();
      }}
    >
      <div className={styles.body}>
        {description ? (
          <Typography.Text type="tertiary" size="small">
            {description}
          </Typography.Text>
        ) : null}

        {loading ? (
          <div className={styles.state}>
            <IconLoading spin />
            <span>正在加载远程章节…</span>
          </div>
        ) : null}
        {error ? <div className={styles.error}>{error}</div> : null}

        {!loading && !error && chapters.length > 0 ? (
          <>
            <div className={styles.toolbar}>
              <Checkbox
                checked={allSelected}
                indeterminate={
                  selectedIds.size > 0 &&
                  selectedIds.size < selectableChapters.length
                }
                disabled={selectableChapters.length === 0 || submitting}
                onChange={() => {
                  setSelectedIds(
                    allSelected
                      ? new Set()
                      : new Set(selectableChapters.map((chapter) => chapter.id))
                  );
                }}
              >
                全选可下载章节
              </Checkbox>
              <Typography.Text type="tertiary" size="small">
                已选 {selectedIds.size}/{selectableChapters.length} 话
              </Typography.Text>
              <Button
                size="small"
                theme="borderless"
                disabled={submitting || selectedIds.size === 0}
                onClick={() => setSelectedIds(new Set())}
              >
                清空
              </Button>
            </div>
            <div className={styles.chapters}>
              {chapters.map((chapter) => {
                const disabled = disabledSet.has(chapter.id);
                return (
                  <label
                    key={chapter.id}
                    className={`${styles.chapterRow} ${
                      disabled ? styles.chapterRowDisabled : ''
                    }`}
                  >
                    <Checkbox
                      checked={disabled || selectedIds.has(chapter.id)}
                      disabled={disabled || submitting}
                      onChange={() => toggleChapter(chapter.id)}
                    />
                    <span className={styles.index}>{chapter.index}</span>
                    <div className={styles.chapterText}>
                      <Typography.Text ellipsis={{ showTooltip: true }}>
                        {chapter.title}
                      </Typography.Text>
                      <Typography.Text type="tertiary" size="small">
                        {[
                          chapter.pageCount
                            ? `${chapter.pageCount} 页`
                            : '页数未知',
                          chapter.id,
                        ].join(' · ')}
                      </Typography.Text>
                    </div>
                    {disabled ? (
                      <Tag size="small" color="green">
                        本地已包含
                      </Tag>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </>
        ) : null}
        {!loading && !error && chapters.length === 0 ? (
          <div className={styles.state}>该系列暂无章节</div>
        ) : null}
      </div>
    </Modal>
  );
}
