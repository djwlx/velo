import { useCallback, useEffect, useState } from 'react';
import { IconCloud, IconLoading, IconRefresh } from '@douyinfe/semi-icons';

import Button from '@douyinfe/semi-ui/lib/es/button';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import { toast } from '@/lib/toast';
import { poll115QrLogin, start115QrLogin } from '@/services/pan115';

import styles from './115-login-dialog.module.scss';

type QrStatus = 'waiting' | 'scanned' | 'authorized' | 'expired' | 'failed';

interface QrLoginView {
  sessionId: string;
  imageDataUrl: string;
}

interface Provider115LoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoginSuccess: () => Promise<unknown>;
}

const statusText: Record<QrStatus, string> = {
  waiting: '等待扫码',
  scanned: '已扫码，请在手机上确认登录',
  authorized: '登录成功',
  expired: '二维码已过期，请重新生成',
  failed: '登录失败，请重新生成二维码',
};

export function Provider115LoginDialog({
  open,
  onOpenChange,
  onLoginSuccess,
}: Provider115LoginDialogProps) {
  const [qrLogin, setQrLogin] = useState<QrLoginView | null>(null);
  const [qrStatus, setQrStatus] = useState<QrStatus>('waiting');
  const [starting, setStarting] = useState(false);

  const handleStartLogin = useCallback(async () => {
    setStarting(true);
    setQrLogin(null);
    setQrStatus('waiting');
    try {
      const response = await start115QrLogin();
      setQrLogin({
        sessionId: response.data.sessionId,
        imageDataUrl: response.data.imageDataUrl,
      });
    } catch {
      setQrStatus('failed');
    } finally {
      setStarting(false);
    }
  }, []);

  useEffect(() => {
    if (open) void handleStartLogin();
  }, [open, handleStartLogin]);

  useEffect(() => {
    const sessionId = qrLogin?.sessionId;
    if (!open || !sessionId) return;

    let active = true;
    let nextPoll: number | undefined;

    const poll = async () => {
      try {
        const response = await poll115QrLogin(sessionId);
        if (!active) return;

        const status = response.data.status;
        setQrStatus(status);
        if (status === 'authorized') {
          onOpenChange(false);
          setQrLogin(null);
          toast.add({ type: 'success', title: '115 账号登录成功' });
          await onLoginSuccess();
          return;
        }
        if (status === 'expired' || status === 'failed') return;
      } catch {
        if (active) setQrStatus('failed');
        return;
      }

      nextPoll = window.setTimeout(() => void poll(), 1500);
    };

    void poll();
    return () => {
      active = false;
      if (nextPoll !== undefined) window.clearTimeout(nextPoll);
    };
  }, [open, qrLogin?.sessionId, onLoginSuccess, onOpenChange]);

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setQrLogin(null);
      setQrStatus('waiting');
    }
  };

  return (
    <Modal
      visible={open}
      centered
      width={480}
      title="登录 115 网盘"
      onCancel={() => handleOpenChange(false)}
      footer={null}
    >
      <p className={styles.description}>使用 115 App 扫描二维码并确认登录。</p>

      <div className={styles.body}>
        {starting ? (
          <>
            <IconLoading spin className={styles.mutedIcon} />
            <p className={styles.status}>正在生成二维码…</p>
          </>
        ) : qrLogin ? (
          <>
            <img
              src={qrLogin.imageDataUrl}
              alt="115 网盘登录二维码"
              className={styles.qrImage}
            />
            <p className={styles.status} aria-live="polite">
              {statusText[qrStatus]}
            </p>
          </>
        ) : (
          <>
            <IconCloud className={styles.mutedIcon} />
            <p className={styles.status} aria-live="polite">
              {statusText[qrStatus]}
            </p>
          </>
        )}
      </div>

      {qrStatus === 'expired' || qrStatus === 'failed' ? (
        <div className={styles.actions}>
          <Button
            icon={<IconRefresh />}
            onClick={() => void handleStartLogin()}
            disabled={starting}
          >
            重新生成二维码
          </Button>
        </div>
      ) : null}
    </Modal>
  );
}
