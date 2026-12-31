import { useEffect, useState } from 'react';
import { Button, Modal, TextArea, Typography } from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import { getMangaLibraryRoots, saveMangaLibraryRoots } from '@/services/manga';

import styles from './index.module.scss';

export function LibraryRootsModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: (roots: string[]) => void;
}) {
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    void getMangaLibraryRoots()
      .then((response) => {
        if (cancelled) return;
        setValue(response.data.roots.join('\n'));
      })
      .catch(() => {
        if (!cancelled) setValue('');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const handleSave = async () => {
    if (saving) return;
    const roots = [
      ...new Set(
        value
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      ),
    ];
    setSaving(true);
    try {
      const response = await saveMangaLibraryRoots(roots);
      toast.add({ type: 'success', title: '本地漫画目录已保存' });
      onSaved(response.data.roots);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      centered
      width="min(92vw, 560px)"
      title="本地漫画目录"
      onCancel={onClose}
      footer={
        <div className={styles.footer}>
          <Button onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button
            theme="solid"
            type="primary"
            loading={saving}
            disabled={loading || saving}
            onClick={() => void handleSave()}
          >
            保存
          </Button>
        </div>
      }
    >
      <div className={styles.body}>
        <Typography.Text type="tertiary" size="small">
          每行填写一个绝对路径。每个目录下按“系列目录 / 章节 CBZ
          或图片目录”组织；本地漫画只直接读取和整理磁盘文件，不会写入数据库。
        </Typography.Text>
        <TextArea
          value={value}
          onChange={setValue}
          disabled={loading || saving}
          autosize={{ minRows: 6, maxRows: 12 }}
          placeholder={'/mnt/manga\n/Volumes/Comics'}
          aria-label="本地漫画目录列表"
        />
      </div>
    </Modal>
  );
}
