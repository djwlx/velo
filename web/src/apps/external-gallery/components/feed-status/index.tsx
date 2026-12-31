import type { Ref } from 'react';
import { IconGallery, IconLoading } from '@douyinfe/semi-icons';
import { Button } from '@douyinfe/semi-ui';

import styles from './index.module.scss';

export function FeedErrorState({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.errorState} role="alert">
      <p>{error}</p>
      <Button onClick={onRetry}>重新加载</Button>
    </div>
  );
}

export function FeedErrorBanner({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.errorBanner} role="alert">
      <span>{error}</span>
      <Button size="small" theme="borderless" onClick={onRetry}>
        重试加载
      </Button>
    </div>
  );
}

export function FeedLoadingState() {
  return (
    <div className={styles.loadingState} aria-label="加载中">
      <IconLoading spin size="large" />
    </div>
  );
}

export function FeedEmptyState({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className={styles.emptyState}>
      <IconGallery size="large" aria-hidden="true" />
      <p>{title}</p>
      {hint ? <p className={styles.emptyHint}>{hint}</p> : null}
    </div>
  );
}

export function FeedFooter({
  hasMore,
  loadingMore,
  sentinelRef,
  hint,
}: {
  hasMore: boolean;
  loadingMore: boolean;
  sentinelRef: Ref<HTMLDivElement>;
  hint: string;
}) {
  if (!hasMore) return null;
  return (
    <div ref={sentinelRef} className={styles.loadMoreRow} aria-live="polite">
      {loadingMore ? (
        <span className={styles.loadMoreStatus}>
          <IconLoading spin aria-hidden="true" />
          {hint}
        </span>
      ) : (
        <span className={styles.loadMoreHint}>继续下滑自动加载</span>
      )}
    </div>
  );
}
