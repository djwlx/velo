import { Button } from '@douyinfe/semi-ui';
import { cachePics } from '@/services/pan115';
import { IconLoading, IconServer } from '@douyinfe/semi-icons';
import { useState } from 'react';

type CacheStatus = 'idle' | 'loading' | 'done' | 'error';

const STATUS_LABELS: Record<Exclude<CacheStatus, 'idle'>, string> = {
  loading: '提交中',
  done: '已开始',
  error: '重试',
};

export interface CacheButtonProps {
  cids: string[];
  label?: string;
  cache?: (cids: string[]) => Promise<unknown>;
}

export function CacheButton({
  cids,
  label = '缓存图片',
  cache = cachePics,
}: CacheButtonProps) {
  const [status, setStatus] = useState<CacheStatus>('idle');

  const handleClick = async () => {
    if (cids.length === 0) return;

    setStatus('loading');
    try {
      await cache(cids);
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  return (
    <Button
      theme="outline"
      type="tertiary"
      size="small"
      disabled={cids.length === 0 || status === 'loading' || status === 'done'}
      icon={status === 'loading' ? <IconLoading spin /> : <IconServer />}
      onClick={handleClick}
    >
      {status === 'idle' ? label : STATUS_LABELS[status]}
    </Button>
  );
}
