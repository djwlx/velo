import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IconArrowLeft,
  IconDelete,
  IconFolderOpen,
  IconLoading,
  IconRefresh,
} from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';
import clsx from 'clsx';

import { getFileDirectoryLocation } from '@/apps/115-files/utils';
import { VideoPlayer } from '@/components/video-player';

import { Modal } from '@douyinfe/semi-ui';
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
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteOpen, navigate]);

  const folderPath = getFileDirectoryLocation(video?.pid ?? '');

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

  return (
    <main className={styles.page}>
      <button
        type="button"
        aria-label="返回首页"
        className={clsx(styles.controlButton, styles.backButton)}
        onClick={() => navigate('/')}
      >
        <IconArrowLeft aria-hidden="true" />
      </button>

      <div className={styles.controls}>
        <button
          type="button"
          aria-label="打开115文件管理"
          className={styles.controlButton}
          onClick={() => navigate(folderPath)}
        >
          <IconFolderOpen aria-hidden="true" />
        </button>
        {video ? (
          <button
            type="button"
            aria-label="删除这个视频"
            className={styles.controlButton}
            onClick={() => setDeleteOpen(true)}
          >
            <IconDelete aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          aria-label={status === 'loading' ? '加载中' : '换一个视频'}
          className={styles.controlButton}
          disabled={status === 'loading'}
          onClick={() => void loadRandomVideo()}
        >
          <IconRefresh spin={status === 'loading'} aria-hidden="true" />
        </button>
      </div>

      {video ? (
        <div className={styles.stage}>
          <VideoPlayer className={styles.player} src={video.src} autoPlay />
        </div>
      ) : status === 'loading' ? (
        <div className={styles.overlay}>
          <IconLoading spin className={styles.spinner} aria-label="加载中" />
        </div>
      ) : (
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
      )}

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
