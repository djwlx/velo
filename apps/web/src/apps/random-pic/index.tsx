import { useCallback, useEffect, useState } from 'react';
import {
  IconArrowLeft,
  IconDelete,
  IconFolderOpen,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { getFileDirectoryLocation } from '@/apps/files/utils';

import { Button, Image, Modal } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import { delete115Files, getRandomPic } from '@/services/pan115';
import type { RandomPicInfo } from '@/services/pan115';

import styles from './index.module.scss';

type LoadStatus = 'loading' | 'ready' | 'error';

export function RandomPicPage() {
  const [, navigate] = useLocation();
  const [pic, setPic] = useState<RandomPicInfo | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadRandomPic = useCallback(async () => {
    setStatus('loading');
    setPic(null);

    try {
      setPic(await getRandomPic());
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadRandomPic();
  }, [loadRandomPic]);

  const handleDelete = async () => {
    if (!pic || deleting) return;

    setDeleting(true);
    try {
      await delete115Files({ ids: [pic.fileId], pickCodes: [pic.pickCode] });
      toast.add({ type: 'success', title: '删除成功' });
      setDeleteOpen(false);
      await loadRandomPic();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setDeleting(false);
    }
  };

  const folderPath = pic?.pid ? getFileDirectoryLocation('115', pic.pid) : null;

  return (
    <main className={styles.page}>
      <div className={styles.viewport}>
        {pic ? (
          <Image
            key={pic.pickCode}
            src={pic.url}
            alt={pic.name || '随机图片'}
            preview={false}
            className={styles.image}
            style={{ width: '100%', height: '100%' }}
            imgStyle={{ width: '100%', height: '100%', objectFit: 'contain' }}
            onError={() => setStatus('error')}
          />
        ) : status === 'loading' ? (
          <IconLoading spin size="large" aria-label="加载中" />
        ) : null}
      </div>

      {status === 'error' ? (
        <div className={styles.errorOverlay}>
          <div className={styles.errorPanel}>
            <p className={styles.errorText}>图片加载失败</p>
            <Button
              theme="light"
              type="tertiary"
              icon={<IconRefresh />}
              onClick={() => void loadRandomPic()}
            >
              重新加载
            </Button>
          </div>
        </div>
      ) : null}

      <div className={styles.toolbar}>
        <Button
          theme="borderless"
          type="tertiary"
          className={styles.control}
          onClick={() => navigate('/')}
          aria-label="返回"
        >
          <IconArrowLeft />
        </Button>

        <div className={styles.toolbarActions}>
          {folderPath ? (
            <Button
              theme="borderless"
              type="tertiary"
              className={styles.control}
              onClick={() => navigate(folderPath)}
              aria-label="打开所在文件夹"
            >
              <IconFolderOpen />
            </Button>
          ) : null}
          {pic ? (
            <Button
              theme="borderless"
              type="tertiary"
              className={styles.control}
              onClick={() => setDeleteOpen(true)}
              aria-label="删除这张图片"
            >
              <IconDelete />
            </Button>
          ) : null}
          <Button
            theme="borderless"
            type="tertiary"
            className={styles.control}
            disabled={status === 'loading'}
            onClick={() => void loadRandomPic()}
            aria-label={status === 'loading' ? '加载中' : '换一张'}
          >
            <IconRefresh spin={status === 'loading'} />
          </Button>
        </div>
      </div>

      <Modal
        visible={deleteOpen}
        title="删除图片"
        centered
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleteOpen(false)}
        onOk={() => void handleDelete()}
      >
        确定要删除「{pic?.name || '这张图片'}」吗？删除后将从 115 网盘中移除。
      </Modal>
    </main>
  );
}

export default RandomPicPage;
