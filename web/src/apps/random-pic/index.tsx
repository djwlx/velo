import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { IconDelete, IconFolderOpen, IconRefresh } from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { getFileDirectoryLocation } from '@/apps/115-files/utils';

import { FloatButton, Image, Modal } from '@douyinfe/semi-ui';
import { ResponsiveImagePreview } from '@/components/image-preview';
import { toast } from '@/lib/toast';
import { delete115Files, getRandomPic } from '@/services/pan115';
import type { RandomPicInfo } from '@/services/pan115';

import styles from './index.module.scss';

type LoadStatus = 'loading' | 'ready' | 'error';

/** 右下角悬浮操作按钮（semi FloatButton），自下而上排列 */
type FloatAction = {
  key: string;
  icon: ReactNode;
  onClick: () => void;
};

export function RandomPicPage() {
  const [, navigate] = useLocation();

  const [pic, setPic] = useState<RandomPicInfo | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 与随机视频一致：换一张时不清空当前图片，旧图保留到新图就绪再替换。
  const loadRandomPic = useCallback(async () => {
    setStatus('loading');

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

  // 快捷键与随机视频一致：Esc 返回首页，空格 / 回车刷新。
  // 焦点在按钮、输入框等控件上时交给原生行为，避免和控件自身的键盘触发（按钮回车点击等）重复执行。
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (deleteOpen || previewOpen) return;
      if (event.key === 'Escape') navigate('/');
      if (event.key !== ' ' && event.key !== 'Enter') return;
      if (event.repeat) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'button, a, input, textarea, select, video, [contenteditable="true"]'
        )
      ) {
        return;
      }
      event.preventDefault();
      if (status !== 'loading') void loadRandomPic();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteOpen, loadRandomPic, navigate, previewOpen, status]);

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

  const folderPath = pic?.pid ? getFileDirectoryLocation(pic.pid) : null;

  // 自下而上：换一张（最近底部，与随机视频页一致）、删除、打开文件夹。
  // 加载中仅图标旋转，不传 disabled（否则按钮会渲染灰色禁用底色），回调内拦截重复点击。
  const floatActions: FloatAction[] = [
    {
      key: 'refresh',
      icon: <IconRefresh spin={status === 'loading'} />,
      onClick: () => {
        if (status !== 'loading') void loadRandomPic();
      },
    },
    ...(pic
      ? [
          {
            key: 'delete',
            icon: <IconDelete />,
            onClick: () => setDeleteOpen(true),
          },
        ]
      : []),
    ...(folderPath
      ? [
          {
            key: 'folder',
            icon: <IconFolderOpen />,
            onClick: () => window.open(folderPath, '_blank', 'noopener'),
          },
        ]
      : []),
  ];

  return (
    <main className={styles.page}>
      <div className={styles.viewport}>
        {pic ? (
          <>
            <Image
              key={pic.pickCode}
              src={pic.url}
              alt={pic.name || '随机图片'}
              className={styles.image}
              imgCls={styles.imageInner}
              preview={false}
              onClick={() => setPreviewOpen(true)}
              onError={() => {
                setPic(null);
                setStatus('error');
              }}
            />
            <ResponsiveImagePreview
              visible={previewOpen}
              src={pic.url}
              onVisibleChange={setPreviewOpen}
            />
          </>
        ) : status === 'error' ? (
          <div className={styles.errorOverlay}>
            <div className={styles.errorPanel}>
              <p className={styles.errorText}>图片加载失败</p>
            </div>
          </div>
        ) : null}
      </div>

      {floatActions.map((action, index) => (
        <FloatButton
          key={action.key}
          shape="square"
          icon={action.icon}
          style={{ bottom: 64 + index * 40 }}
          onClick={action.onClick}
        />
      ))}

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
