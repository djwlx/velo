import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  IconDelete,
  IconFolderOpen,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { getFileDirectoryLocation } from '@/apps/115-files/utils';
import { VideoPlayer } from '@/components/video-player';

import { FloatButton, Modal } from '@douyinfe/semi-ui';
import { toast } from '@/lib/toast';
import {
  delete115Files,
  getRandomVideo,
  getRandomVideoStreamUrl,
  type RandomVideoInfo,
} from '@/services/pan115';

import styles from './index.module.scss';

type RandomVideo = {
  id: string;
  fileId: string;
  name: string;
  src: string;
  pid: string | null;
};

type LoadStatus = 'loading' | 'ready' | 'error';

/** 右下角悬浮操作按钮（semi FloatButton），自下而上排列 */
type FloatAction = {
  key: string;
  icon: ReactNode;
  onClick: () => void;
};

const MAX_DUPLICATE_RETRIES = 5;
const MAX_EXCLUDE_CODES = 500;

const isNotFound = (error: unknown): boolean =>
  error instanceof Error &&
  'status' in error &&
  (error as { status?: number }).status === 404;

const isFullscreenActive = (): boolean =>
  typeof document !== 'undefined' &&
  Boolean(
    document.fullscreenElement ??
    (document as Document & { webkitFullscreenElement?: Element | null })
      .webkitFullscreenElement
  );

export function RandomVideoPage() {
  const [, navigate] = useLocation();

  const [video, setVideo] = useState<RandomVideo | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const seenIds = useRef(new Set<string>());

  // 与随机图片一致：一次只加载一个视频，换一个时替换当前视频。
  const loadRandomVideo = useCallback(async () => {
    setStatus('loading');
    setStatusMessage(null);

    try {
      let selected: RandomVideoInfo | undefined;
      for (let attempt = 0; attempt < MAX_DUPLICATE_RETRIES; attempt++) {
        const candidate = await getRandomVideo(
          [...seenIds.current].slice(-MAX_EXCLUDE_CODES)
        );
        if (!seenIds.current.has(candidate.pickCode)) {
          selected = candidate;
          break;
        }
      }

      if (!selected) {
        setStatus('error');
        setStatusMessage('暂时没找到新视频，请重试');
        return;
      }

      seenIds.current.add(selected.pickCode);
      setVideo({
        id: selected.pickCode,
        fileId: selected.fileId,
        name: selected.name || '随机视频',
        src: getRandomVideoStreamUrl(selected.pickCode),
        pid: selected.pid ?? null,
      });
      setStatus('ready');
    } catch (caught) {
      setStatus('error');
      setStatusMessage(
        isNotFound(caught) ? '缓存视频已全部看完' : '视频加载失败，请稍后重试'
      );
    }
  }, []);

  useEffect(() => {
    void loadRandomVideo();
  }, [loadRandomVideo]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (deleteOpen) return;
      if (event.key === 'Escape' && !isFullscreenActive()) navigate('/');

      // 快捷键：空格 / 回车刷新。焦点在播放器、按钮等控件上时交给原生行为，
      // 避免和控件自身的键盘触发（播放/暂停、按钮回车点击）重复执行。
      if (event.key !== ' ' && event.key !== 'Enter') return;
      if (event.repeat || isFullscreenActive()) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'button, a, input, textarea, select, video, [contenteditable="true"]',
        )
      ) {
        return;
      }
      event.preventDefault();
      if (status !== 'loading') void loadRandomVideo();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteOpen, loadRandomVideo, navigate, status]);

  const folderPath = video?.pid ? getFileDirectoryLocation(video.pid) : null;

  const handleDelete = async () => {
    if (!video || deleting) return;

    setDeleting(true);
    try {
      await delete115Files({
        ids: [video.fileId],
        pickCodes: [video.id],
      });
      toast.add({ type: 'success', title: '删除成功' });
      setDeleteOpen(false);
      await loadRandomVideo();
    } catch {
      // 请求层已经提示错误，保持对话框打开以便重试。
    } finally {
      setDeleting(false);
    }
  };

  // Native fullscreen on mobile shows the document title; keep it in sync with
  // the current video instead of the app's default "velo" title.
  useEffect(() => {
    const originalTitle = document.title;
    document.title = video?.name ?? originalTitle;
    return () => {
      document.title = originalTitle;
    };
  }, [video?.name]);

  // 自下而上：换一个（最近底部，避开播放控制条）、删除、打开文件夹。
  // 删除/文件夹与随机图片页一致：视频加载成功后才显示。
  // 加载中仅图标旋转，不传 disabled（否则按钮会渲染灰色禁用底色），回调内拦截重复点击。
  const floatActions: FloatAction[] = [
    {
      key: 'refresh',
      icon: <IconRefresh spin={status === 'loading'} />,
      onClick: () => {
        if (status !== 'loading') void loadRandomVideo();
      },
    },
    ...(video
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
      {floatActions.map((action, index) => (
        <FloatButton
          key={action.key}
          shape="square"
          icon={action.icon}
          style={{ bottom: 64 + index * 40 }}
          onClick={action.onClick}
        />
      ))}

      {video ? (
        <div className={styles.stage}>
          <VideoPlayer className={styles.player} src={video.src} autoPlay />
        </div>
      ) : status === 'error' ? (
        <div className={styles.overlay}>
          <div className={styles.statusPanel}>
            <p className={styles.statusText}>{statusMessage}</p>
            <button
              type="button"
              className={styles.retryButton}
              onClick={() => void loadRandomVideo()}
            >
              <IconRefresh aria-hidden="true" />
              重试
            </button>
          </div>
        </div>
      ) : null}

      {status === 'error' && video ? (
        <div className={styles.statusHint}>{statusMessage}</div>
      ) : null}

      <Modal
        visible={deleteOpen}
        title="删除视频"
        centered
        okText="删除"
        cancelText="取消"
        confirmLoading={deleting}
        okButtonProps={{ type: 'danger' }}
        onCancel={() => setDeleteOpen(false)}
        onOk={() => void handleDelete()}
      >
        确定要删除「{video?.name || '这个视频'}」吗？删除后将从 115
        网盘中移除。
      </Modal>
    </main>
  );
}

export default RandomVideoPage;
