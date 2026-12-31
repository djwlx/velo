import { useEffect, useState } from 'react';
import { IconLoading } from '@douyinfe/semi-icons';
import { Input, Modal, Select, Tag, Typography } from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import {
  getMangaLibraryOrganizeOptions,
  organizeMangaLibrarySeries,
} from '@/services/manga';
import type {
  MangaLibraryOrganizeOptions,
  MangaLibrarySeriesDetail,
} from '@/services/manga';

import styles from './index.module.scss';

export function OrganizeModal({
  localSeriesId,
  defaultTitle,
  onClose,
  onOrganized,
}: {
  localSeriesId: string;
  defaultTitle: string;
  onClose: () => void;
  onOrganized: (detail: MangaLibrarySeriesDetail) => void;
}) {
  const [options, setOptions] = useState<MangaLibraryOrganizeOptions | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    void getMangaLibraryOrganizeOptions(localSeriesId, {
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setOptions(response.data);
        setSelectedCategory(response.data.categories[0] ?? '');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : '加载分类失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [localSeriesId]);

  const category = newCategory.trim() || selectedCategory.trim();
  const seriesName = options?.seriesName || defaultTitle || '未命名';
  const preview = `star/${category || '分类'}/${seriesName}`;

  const handleOrganize = async () => {
    if (saving || loading) return;
    if (!category) {
      toast.add({ type: 'warning', title: '请选择已有分类或输入新分类名称' });
      return;
    }
    if (category.includes('/') || category.includes('\\')) {
      toast.add({ type: 'warning', title: '分类名称不能包含路径分隔符' });
      return;
    }
    setSaving(true);
    try {
      const response = await organizeMangaLibrarySeries(
        localSeriesId,
        category
      );
      toast.add({ type: 'success', title: `已移动到 ${preview}` });
      onOrganized(response.data);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible
      centered
      width="min(92vw, 520px)"
      title="整理完成"
      okText="确认移动"
      cancelText="取消"
      confirmLoading={saving}
      okButtonProps={{ disabled: loading || saving || !category }}
      closable={!saving}
      maskClosable={!saving}
      onOk={() => void handleOrganize()}
      onCancel={() => {
        if (!saving) onClose();
      }}
    >
      <div className={styles.body}>
        <Typography.Text type="tertiary" size="small">
          选择已有分类或输入新分类，将整个系列目录移动到{' '}
          <Typography.Text code>star/分类/系列/</Typography.Text>{' '}
          下，章节文件保持不变。
        </Typography.Text>

        {loading ? (
          <div className={styles.state}>
            <IconLoading spin />
            <span>正在读取分类…</span>
          </div>
        ) : null}
        {loadError ? <div className={styles.error}>{loadError}</div> : null}

        {!loading && !loadError ? (
          <>
            <div className={styles.field}>
              <Typography.Text size="small">已有分类</Typography.Text>
              <Select
                value={selectedCategory || undefined}
                optionList={(options?.categories ?? []).map((item) => ({
                  label: item,
                  value: item,
                }))}
                placeholder={
                  options?.categories.length
                    ? '选择已有分类'
                    : '还没有分类，可在下方新建'
                }
                disabled={saving || !options?.categories.length}
                aria-label="已有分类"
                onChange={(value) =>
                  setSelectedCategory(typeof value === 'string' ? value : '')
                }
              />
            </div>
            <div className={styles.field}>
              <Typography.Text size="small">
                新建分类（填写后优先使用）
              </Typography.Text>
              <Input
                value={newCategory}
                onChange={setNewCategory}
                maxLength={120}
                disabled={saving}
                placeholder="输入新分类名称"
                aria-label="新建分类"
              />
            </div>
            <div className={styles.preview}>
              <Typography.Text type="tertiary" size="small">
                目标位置
              </Typography.Text>
              <Tag size="small" color="blue">
                {preview}
              </Tag>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
